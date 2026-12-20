// Local, opt-in OCR. A checkpoint transaction records one bounded batch at a time.
import {DatabaseSync} from 'node:sqlite';
import {closeSync,lstatSync,openSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {extractDocument,maxDocumentBytes} from './document-reader.mjs';
import {indexDocument} from './document-index.mjs';
import {validateOcrOptions} from './ocr.mjs';

const APP_ID=0x52504f43, VERSION='research-v4-book-ocr-1', MAX_TEXT=2_000_000;
const SCHEMA=`
CREATE TABLE IF NOT EXISTS jobs(
 id TEXT PRIMARY KEY, source TEXT NOT NULL, title TEXT NOT NULL, format TEXT NOT NULL,
 content_hash TEXT NOT NULL, languages TEXT NOT NULL, page_count INTEGER NOT NULL,
 status TEXT NOT NULL, document_id TEXT
);
CREATE TABLE IF NOT EXISTS pages(
 job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
 page INTEGER NOT NULL, kind TEXT NOT NULL, section TEXT, issue TEXT, characters INTEGER NOT NULL,
 PRIMARY KEY(job_id,page)
);
`;
function hash(value){return createHash('sha256').update(value).digest('hex');}
function int(n,min,max){return Number.isSafeInteger(n)&&n>=min&&n<=max;}
function transaction(db,fn){
 db.exec('BEGIN IMMEDIATE');
 try{const x=fn();db.exec('COMMIT');return x;}
 catch(e){db.exec('ROLLBACK');throw e;}
}
function checkpointDB(root){
 const dir=lstatSync(root);
 if(!dir.isDirectory()||dir.isSymbolicLink()||(dir.mode&0o077)!==0)throw Error('Use a private OCR data directory (0700)');
 const f=join(root,'ocr-progress.sqlite');
 try{closeSync(openSync(f,'wx',0o600));}
 catch(e){if(e.code!=='EEXIST')throw e;const file=lstatSync(f);if(!file.isFile()||file.isSymbolicLink()||(file.mode&0o077)!==0)throw Error('Use a private OCR checkpoint file (0600)');}
 const db=new DatabaseSync(f,{enableForeignKeyConstraints:true});
 try{
  db.exec('PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;');
  transaction(db,()=>{
   const v=db.prepare('PRAGMA user_version').get().user_version, id=db.prepare('PRAGMA application_id').get().application_id;
   if(!id&&!v){
    if(db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'").get().n)throw Error('Not an empty OCR checkpoint');
    db.exec(SCHEMA);db.exec('PRAGMA application_id='+APP_ID+'; PRAGMA user_version=1;');
   }else if(id!==APP_ID||v!==1)throw Error('Unsupported OCR checkpoint');
  });
  return db;
 }catch(e){db.close();throw e;}
}
function checkRead(r,contentHash,pageCount){
 if(r?.contentSha256!==contentHash||!int(r.pageCount,1,2000)||(pageCount!==undefined&&r.pageCount!==pageCount)||!Array.isArray(r.sections)||!Array.isArray(r.ocrAttemptedPages))throw Error('Page extraction identity or dimensions disagree');
 const pages=new Map();
 for(const s of r.sections){
  if(s?.locator?.type!=='page'||!int(s.locator.number,1,r.pageCount)||typeof s.text!=='string'||!s.text.trim()||pages.has(s.locator.number))throw Error('Invalid page extraction');
  pages.set(s.locator.number,s);
 }
 return pages;
}
function project(db,job){
 const rows=db.prepare('SELECT page,kind,issue FROM pages WHERE job_id=? ORDER BY page').all(job.id);
 const known=new Set(rows.map(r=>r.page)),bad=rows.filter(r=>r.kind==='unread').map(r=>({page:r.page,reason:r.issue}));
 let nextPage=null;
 for(let p=1;p<=job.page_count;p++)if(!known.has(p)){nextPage=p;break;}
 return {jobId:job.id,status:job.status,pageCount:job.page_count,processedPages:rows.length,pendingPages:job.page_count-rows.length,nextPage,ocrPages:rows.filter(r=>r.kind==='ocr').length,unreadPages:bad,documentId:job.document_id};
}
export async function resumeBookOcr({root,store,bytes,source,title='',format,approved=false,languages='eng',batchPages=5,maxBatches=2000,onCheckpoint,beforeOcr},{extract=extractDocument}={}){
 if(approved!==true)throw Error('Access and rights review required');
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>maxDocumentBytes)throw Error('Invalid document size');
 if(!['pdf','djvu'].includes(format)||typeof title!=='string'||title.length>1000||typeof source!=='string'||source.length>4096)throw Error('Invalid OCR book');
 const u=new URL(source);if(u.protocol!=='https:'||u.username||u.password)throw Error('Invalid book source');
 if(!int(maxBatches,1,2000)||!int(batchPages,1,10)||typeof languages!=='string'||(onCheckpoint!==undefined&&typeof onCheckpoint!=='function')||(beforeOcr!==undefined&&typeof beforeOcr!=='function'))throw Error('Invalid OCR job bounds');
 validateOcrOptions({languages,maxPages:batchPages});
 const data=Buffer.from(bytes),contentHash=hash(data),id=hash(JSON.stringify([VERSION,source,format,contentHash,languages]));
 const db=checkpointDB(root);
 try{
  const get=db.prepare('SELECT * FROM jobs WHERE id=?');
  const add=db.prepare('INSERT INTO pages VALUES(?,?,?,?,?,?)');
  let job=get.get(id);
  if(!job){
   const native=await extract(data,format,{approved:true,ocr:false});
   const pages=checkRead(native,contentHash);
   if(native.ocrAttemptedPages.length||[...pages.values()].some(x=>x.extractionMethod==='ocr'))throw Error('Native scan unexpectedly used OCR');
   transaction(db,()=>{
    if(get.get(id))return;
    db.prepare("INSERT INTO jobs VALUES(?,?,?,?,?,?,?,'reading',NULL)").run(id,source,title,format,contentHash,languages,native.pageCount);
    for(const [p,s] of pages)add.run(id,p,'native',JSON.stringify(s),null,s.text.length);
   });
   job=get.get(id);
  }
  let batches=0,checked=false;
  while(job.status==='reading'){
   db.exec('BEGIN IMMEDIATE');
   let closed=false;
   try{
    job=get.get(id);
    const state=project(db,job);
    if(job.status!=='reading'){
     db.exec('COMMIT');closed=true;break;
    }
    if(!state.pendingPages){
     const pages=db.prepare('SELECT section FROM pages WHERE job_id=? AND section IS NOT NULL ORDER BY page').all(id).map(r=>JSON.parse(r.section));
     const indexed=pages.length?store.saveDocument(indexDocument({source:job.source,title:job.title,format:job.format,sections:pages})).documentId:null;
     db.prepare('UPDATE jobs SET status=?,document_id=? WHERE id=?').run(state.unreadPages.length?'done_with_gaps':'done',indexed,id);
     db.exec('COMMIT');closed=true;job=get.get(id);break;
    }
    if(batches>=maxBatches){db.exec('COMMIT');closed=true;break;}
    if(!checked){if(beforeOcr)await beforeOcr(languages);checked=true;}
    const seen=new Set(db.prepare('SELECT page FROM pages WHERE job_id=?').all(id).map(r=>r.page));
    const expected=[];
    for(let p=state.nextPage;p<=job.page_count&&expected.length<batchPages;p++)if(!seen.has(p))expected.push(p);
    const r=await extract(data,format,{approved:true,ocr:{languages,maxPages:batchPages,fromPage:state.nextPage}});
    const pages=checkRead(r,contentHash,job.page_count);
    if(expected.length!==r.ocrAttemptedPages.length||expected.some((p,i)=>p!==r.ocrAttemptedPages[i]))throw Error('Unexpected OCR page sequence; checkpoint was not advanced');
    const errors=new Map((r.ocrReport?.errors??[]).map(o=>[o.page,String(o.error).slice(0,160)]));
    if([...errors.values()].some(e=>e.startsWith('Parser unavailable:')))throw Error('OCR tools unavailable; previous batches were kept');
    const total=db.prepare("SELECT coalesce(sum(characters),0) AS n FROM pages WHERE job_id=?").get(id).n;
    let added=0;
    for(const p of expected){
     const s=pages.get(p);
     if(s&&(s.extractionMethod!=='ocr'||s.ocrLanguages!==languages||!Number.isFinite(s.ocrConfidence)||s.ocrConfidence<0||s.ocrConfidence>100))throw Error('Invalid OCR page evidence');
     if(s)added+=s.text.length;
     if(s)add.run(id,p,'ocr',JSON.stringify(s),null,s.text.length);
     else add.run(id,p,'unread',null,errors.get(p)??'No text recognized',0);
    }
    if(total+added>MAX_TEXT)throw Error('Book text limit exceeded');
    db.exec('COMMIT');closed=true;batches++;
    if(onCheckpoint)await onCheckpoint(project(db,get.get(id)));
   }catch(e){if(!closed)db.exec('ROLLBACK');throw e;}
  }
  return {...project(db,get.get(id)),batchesThisRun:batches};
 }finally{db.close();}
}
