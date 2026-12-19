// Node 22.13+ built-in SQLite. No service, external package or network needed.
import {DatabaseSync} from 'node:sqlite';
import {openSync,closeSync,lstatSync} from 'node:fs';
import {tokenizeTerms} from './document-index.mjs';
const HASH=/^[a-f0-9]{64}$/;
const STATUS='unverified_document_text';
const APP_ID=0x52505634; // RPV4, prevents accidentally modifying another SQLite database.
const SCHEMA=`
CREATE TABLE IF NOT EXISTS documents(
 id TEXT PRIMARY KEY, source TEXT NOT NULL, title TEXT NOT NULL,
 format TEXT NOT NULL, indexed_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chunks(
 document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
 start_offset INTEGER NOT NULL, body TEXT NOT NULL, locator TEXT,
 section_offset INTEGER, extraction_method TEXT, ocr_confidence REAL, ocr_languages TEXT,
 PRIMARY KEY(document_id,start_offset)
);
CREATE TABLE IF NOT EXISTS terms(
 term TEXT NOT NULL, document_id TEXT NOT NULL, start_offset INTEGER NOT NULL,
 weight REAL NOT NULL, PRIMARY KEY(term,document_id,start_offset),
 FOREIGN KEY(document_id,start_offset) REFERENCES chunks(document_id,start_offset) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS terms_chunk ON terms(document_id,start_offset);
CREATE TABLE IF NOT EXISTS reading_cache(
 source TEXT NOT NULL, content_hash TEXT NOT NULL, profile TEXT NOT NULL,
 document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
 PRIMARY KEY(source,content_hash,profile)
);
`;
function assertSource(source){
 if(typeof source!=='string'||source.length>4096)throw Error('Invalid source');
 const url=new URL(source);
 if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid source');
}
function assertCache(source,hash,profile){
 assertSource(source);
 if(typeof hash!=='string'||!HASH.test(hash)||typeof profile!=='string'||!profile.length||profile.length>500)throw Error('Invalid cache key');
}
function termWeights(text){
 const counts=new Map();
 for(const term of tokenizeTerms(text))counts.set(term,(counts.get(term)||0)+1);
 return [...counts].map(([term,count])=>[term,Math.log1p(count)]);
}
function validateDoc(doc){
 if(!doc||typeof doc.id!=='string'||!HASH.test(doc.id)||doc.status!==STATUS||typeof doc.title!=='string'||doc.title.length>1000||!['txt','pdf','djvu','epub','fb2'].includes(doc.format)||!Array.isArray(doc.chunks)||!doc.chunks.length||doc.chunks.length>4000)throw Error('Invalid indexed document');
 assertSource(doc.source);
 let length=0;
 const offsets=new Set();
 for(const c of doc.chunks){
  if(!c||c.documentId!==doc.id||!Number.isSafeInteger(c.start)||c.start<0||offsets.has(c.start)||typeof c.text!=='string'||!c.text.trim()||Array.from(c.text).length>1200)throw Error('Invalid index chunk');
  offsets.add(c.start);length+=c.text.length;
  if(c.locator&&(!['page','section','document'].includes(c.locator.type)||!Number.isSafeInteger(c.locator.number)||c.locator.number<1||!Number.isSafeInteger(c.sectionOffset)||c.sectionOffset<0||(c.locator.label!==undefined&&(typeof c.locator.label!=='string'||c.locator.label.length>1000))))throw Error('Invalid page provenance');
  if(c.extractionMethod!==undefined&&c.extractionMethod!=='ocr')throw Error('Invalid extraction method');
  if(c.extractionMethod==='ocr'&&(!c.locator||!Number.isFinite(c.ocrConfidence)||c.ocrConfidence<0||c.ocrConfidence>100||typeof c.ocrLanguages!=='string'||!/^([a-z]{3})(\+[a-z]{3}){0,4}$/.test(c.ocrLanguages)))throw Error('Invalid OCR provenance');
 }
 if(length>2_500_000)throw Error('Index size exceeded');
}
function protectFile(path){
 if(typeof path!=='string'||!path||path===':memory:')throw Error('A persistent SQLite file path is required');
 try{closeSync(openSync(path,'wx',0o600));}
 catch(e){if(e.code!=='EEXIST')throw e;const info=lstatSync(path);if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o077)!==0)throw Error('Library file must be a private regular file (0600)');}
}
function provenance(row){
 return {...(row.locator?{locator:JSON.parse(row.locator),sectionOffset:row.section_offset}:{}),...(row.extraction_method==='ocr'?{extractionMethod:'ocr',ocrConfidence:row.ocr_confidence,ocrLanguages:row.ocr_languages}:{})};
}
export function openLibraryStore(path,{readOnly=false}={}){
 if(readOnly){
  const info=lstatSync(path);
  if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o077)!==0)throw Error('Library file must be private');
 }else protectFile(path);
 const db=new DatabaseSync(path,{readOnly,enableForeignKeyConstraints:true});
 try{
  db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
  const version=db.prepare('PRAGMA user_version').get().user_version;
  const appId=db.prepare('PRAGMA application_id').get().application_id;
  if(version===0&&appId===0&&!readOnly){
   if(db.prepare("SELECT COUNT(*) AS n FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'").get().n!==0)throw Error('Not an empty research library database');
  }else if(version!==1||appId!==APP_ID)throw Error('Unsupported library schema');
  if(!readOnly){
   db.exec('BEGIN IMMEDIATE');
   try{db.exec(SCHEMA);db.exec('PRAGMA application_id='+APP_ID+'; PRAGMA user_version=1; COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
  }
 }catch(e){db.close();throw e;}
 function saveDocument(doc,{cache}={}){
  if(readOnly)throw Error('Library store is read-only');
  validateDoc(doc);
  if(cache)assertCache(doc.source,cache.contentHash,cache.profile);
  db.exec('BEGIN IMMEDIATE');
  try{
   const inserted=db.prepare('INSERT INTO documents VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING').run(doc.id,doc.source,doc.title,doc.format,new Date().toISOString()).changes>0;
   if(inserted){
    const chunk=db.prepare('INSERT INTO chunks VALUES(?,?,?,?,?,?,?,?)');
    const term=db.prepare('INSERT INTO terms VALUES(?,?,?,?)');
    for(const c of doc.chunks){
     chunk.run(doc.id,c.start,c.text,c.locator?JSON.stringify(c.locator):null,c.sectionOffset??null,c.extractionMethod??null,c.ocrConfidence??null,c.ocrLanguages??null);
     for(const [key,weight] of termWeights(c.text))term.run(key,doc.id,c.start,weight);
    }
   }else {
    const original=db.prepare('SELECT source,format FROM documents WHERE id=?').get(doc.id);
    if(original.source!==doc.source||original.format!==doc.format)throw Error('Document identity collision');
   }
   if(cache?.complete===true)db.prepare('INSERT INTO reading_cache VALUES(?,?,?,?) ON CONFLICT(source,content_hash,profile) DO UPDATE SET document_id=excluded.document_id').run(doc.source,cache.contentHash,cache.profile,doc.id);
   db.exec('COMMIT');
   return {documentId:doc.id,inserted};
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 function findReading(source,contentHash,profile){
  assertCache(source,contentHash,profile);
  return db.prepare('SELECT document_id FROM reading_cache WHERE source=? AND content_hash=? AND profile=?').get(source,contentHash,profile)?.document_id??null;
 }
 function search(query,limit=20){
  if(typeof query!=='string'||query.length>500||!Number.isInteger(limit)||limit<1||limit>100)throw Error('Invalid search query');
  const q=[...new Set(tokenizeTerms(query))];
  if(!q.length)return [];
  if(q.length>100)throw Error('Too many search terms');
  const placeholders=q.map(()=>'?').join(',');
  const rows=db.prepare(`WITH hits AS (
   SELECT document_id,start_offset, (COUNT(*) * 1.0 / ?) * (1+SUM(weight)) AS score
   FROM terms WHERE term IN (${placeholders}) GROUP BY document_id,start_offset
   ORDER BY score DESC,start_offset,document_id LIMIT ?
  ) SELECT hits.score,d.id,d.source,d.title,d.format,c.* FROM hits
  JOIN documents d ON d.id=hits.document_id
  JOIN chunks c ON c.document_id=hits.document_id AND c.start_offset=hits.start_offset
  ORDER BY hits.score DESC,c.start_offset,d.id`).all(q.length,...q,limit);
  return rows.map(r=>({documentId:r.id,source:r.source,title:r.title,format:r.format,start:r.start_offset,text:r.body,score:r.score,status:STATUS,...provenance(r)}));
 }
 function exportDocument(id){
  if(typeof id!=='string'||!HASH.test(id))throw Error('Invalid document ID');
  const row=db.prepare('SELECT * FROM documents WHERE id=?').get(id);
  if(!row)return null;
  return {document:{...row},chunks:db.prepare('SELECT * FROM chunks WHERE document_id=? ORDER BY start_offset').all(id).map(c=>({...c,locator:c.locator?JSON.parse(c.locator):null}))};
 }
 // Explicitly refuse oversized corpora rather than present a partial statistical model as complete.
 function latentCorpus(){
  const count=db.prepare('SELECT COUNT(*) AS n FROM chunks').get().n;
  if(count<3||count>500)throw Error('Latent search requires 3–500 passages; use concept search for larger libraries');
  return db.prepare("SELECT d.id,d.source,d.title,d.format,c.* FROM chunks c JOIN documents d ON d.id=c.document_id ORDER BY d.id,c.start_offset").all().map(r=>({documentId:r.id,source:r.source,title:r.title,format:r.format,start:r.start_offset,text:r.body,status:STATUS,...provenance(r)}));
 }
 function stats(){return {documents:db.prepare('SELECT COUNT(*) AS n FROM documents').get().n,chunks:db.prepare('SELECT COUNT(*) AS n FROM chunks').get().n,cachedReadings:db.prepare('SELECT COUNT(*) AS n FROM reading_cache').get().n};}
 return {saveDocument,findReading,search,exportDocument,latentCorpus,stats,close:()=>db.close()};
}
