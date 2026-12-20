import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {resumeBookOcr} from './resumable-ocr.mjs';
import {openLibraryStore} from './local-library-store.mjs';
const native={text:'native frontpage',locator:{type:'page',number:1}};
const recognized=(p,languages)=>({text:'parsed marker '+p,locator:{type:'page',number:p},extractionMethod:'ocr',ocrConfidence:90,ocrLanguages:languages});
const book={bytes:Buffer.from('%PDF-1 test content'),source:'https://example.org/book',format:'pdf',title:'Book',approved:true,languages:'eng',batchPages:1};
function fixture({unread=[],failed=false}={}){
 const attempts=[];
 const extract=async(bytes,format,{ocr})=>{
  const selected=ocr?[2,3,4].filter(x=>x>=ocr.fromPage).slice(0,ocr.maxPages):[];
  attempts.push([...selected]);
  const sections=[native,...selected.filter(x=>!failed&&!unread.includes(x)).map(x=>recognized(x,ocr.languages))];
  return {format,pageCount:4,contentSha256:createHash('sha256').update(bytes).digest('hex'),sections,ocrAttemptedPages:selected,ocrReport:{errors:failed?selected.map(page=>({page,error:'Parser unavailable: tesseract'})):[]}};
 };
 return {extract,attempts};
}
async function local(fn){
 const root=await mkdtemp(join(tmpdir(),'ocr-job-test-'));const library=join(root,'library.sqlite');
 try{await fn(root,library);}finally{await rm(root,{recursive:true,force:true});}
}
test('the checkpoint survives a stopped worker, resumes the next page and indexes only once',()=>local(async(root,lib)=>{
 const f=fixture();let store=openLibraryStore(lib);
 try{
  await assert.rejects(resumeBookOcr({...book,root,store,onCheckpoint:s=>{assert.equal(s.nextPage,3);throw Error('stop after committed batch');}},f),/stop after committed batch/);
  assert.equal(store.stats().documents,0);assert.deepEqual(f.attempts,[[],[2]]);
 }finally{store.close();}
 store=openLibraryStore(lib);
 try{
  const r=await resumeBookOcr({...book,root,store,batchPages:2},f);
  assert.equal(r.status,'done');assert.equal(r.ocrPages,3);assert.equal(r.pageCount,4);assert.equal(r.pendingPages,0);
  assert.deepEqual(f.attempts,[[],[2],[3,4]]);
  assert.equal(store.stats().documents,1);assert.equal(store.search('marker 4')[0].locator.number,4);
  assert.equal(store.search('native frontpage')[0].extractionMethod,undefined);
  const again=await resumeBookOcr({...book,root,store},f);
  assert.equal(again.documentId,r.documentId);assert.equal(again.batchesThisRun,0);
  assert.equal(store.stats().documents,1);assert.equal((await stat(join(root,'ocr-progress.sqlite'))).mode&0o777,0o600);
 }finally{store.close();}
}));
test('unreadable pages stay explicit and do not cause an infinite retry',()=>local(async(root,lib)=>{
 const f=fixture({unread:[3]}),store=openLibraryStore(lib);
 try{
  const r=await resumeBookOcr({...book,root,store,batchPages:2,maxBatches:1},f);
  assert.equal(r.status,'reading');assert.equal(r.nextPage,4);assert.deepEqual(r.unreadPages,[{page:3,reason:'No text recognized'}]);
  assert.equal(store.stats().documents,0);
  const done=await resumeBookOcr({...book,root,store},f);
  assert.equal(done.status,'done_with_gaps');assert.equal(done.pendingPages,0);assert.equal(done.ocrPages,2);
  assert.equal(store.stats().documents,1);assert.equal(store.search('marker 4')[0].locator.number,4);
 }finally{store.close();}
}));
test('unavailable tool cannot advance checkpoint, and changed input is not attached to an unfinished job',()=>local(async(root,lib)=>{
 const failed=fixture({failed:true}),good=fixture(),store=openLibraryStore(lib);
 try{
  await assert.rejects(resumeBookOcr({...book,root,store},failed),/previous batches were kept/);
  const first=await resumeBookOcr({...book,root,store,maxBatches:1},good);
  assert.deepEqual(good.attempts,[[2]]);
  assert.equal(first.nextPage,3);
  const other=await resumeBookOcr({...book,bytes:Buffer.from('%PDF different'),root,store,maxBatches:1},good);
  assert.notEqual(other.jobId,first.jobId);assert.equal(other.nextPage,3);assert.deepEqual(good.attempts,[[2],[],[2]]);
  assert.equal(store.stats().documents,0);
 }finally{store.close();}
}));

test('a failure after writing the index but before final checkpoint does not duplicate the document',()=>local(async(root,lib)=>{
 const f=fixture(),store=openLibraryStore(lib);
 try{
  const crash={saveDocument:(...args)=>{store.saveDocument(...args);throw Error('interrupted at finalize');}};
  await assert.rejects(resumeBookOcr({...book,root,store:crash,batchPages:3},f),/interrupted at finalize/);
  assert.equal(store.stats().documents,1);
  const r=await resumeBookOcr({...book,root,store},f);
  assert.equal(r.status,'done');assert.equal(r.batchesThisRun,0);
  assert.equal(store.stats().documents,1);
  assert.deepEqual(f.attempts,[[],[2,3,4]]);
 }finally{store.close();}
}));
