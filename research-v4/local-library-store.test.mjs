import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,stat,chmod} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openLibraryStore} from './local-library-store.mjs';
import {indexDocument,searchIndex} from './document-index.mjs';
import {indexApprovedBytes} from './persistent-reader.mjs';
import {createStoredLibrarySearchHandler} from './mcp-library.mjs';
async function withPath(fn){
 const dir=await mkdtemp(join(tmpdir(),'research-store-'));
 try{return await fn(join(dir,'library.sqlite'));}finally{await rm(dir,{recursive:true,force:true});}
}
const source='https://example.org/book.pdf';
const doc=indexDocument({source,title:'Manual',format:'pdf',sections:[
 {text:'Nokia аккумулятор մարտկոց voltage',locator:{type:'page',number:2},extractionMethod:'ocr',ocrConfidence:91,ocrLanguages:'eng+rus+hye'},
 {text:'Nokia service manual battery voltage voltage',locator:{type:'page',number:3}}
]});
test('persistent index survives process-style reopen; rankings and OCR metadata match existing search',()=>withPath(async path=>{
 let store=openLibraryStore(path);
 assert.equal(store.saveDocument(doc).inserted,true);
 assert.equal(store.saveDocument(doc).inserted,false);
 assert.deepEqual(store.stats(),{documents:1,chunks:2,cachedReadings:0});
 store.close();
 assert.equal((await stat(path)).mode&0o777,0o600);
 store=openLibraryStore(path,{readOnly:true});
 try{
  for(const q of ['Nokia voltage','АККУМУЛЯТОР','մարտկոց','unknown']){
   const expected=searchIndex([doc],q);
   const actual=store.search(q);
   assert.deepEqual(actual.map(({score,...hit})=>hit),expected.map(({score,...hit})=>hit));
   actual.forEach((hit,i)=>assert.ok(Math.abs(hit.score-expected[i].score)<1e-10));
  }
  const row=store.exportDocument(doc.id);
  assert.equal(row.chunks[0].locator.number,2);
  assert.equal(row.chunks[0].ocr_confidence,91);
  assert.equal(row.document.id,doc.id);
  assert.throws(()=>store.saveDocument(doc),/read-only/);
  const handler=createStoredLibrarySearchHandler(store);
  const answer=JSON.parse((await handler({query:'մարտկոց'})).content[0].text);
  assert.equal(answer.results[0].ocrLanguages,'eng+rus+hye');
  assert.equal(answer.results[0].status,'unverified_document_text');
  await assert.rejects(handler({query:'Nokia',limit:999}),/Invalid/);
 }finally{store.close();}
}));
test('approved unchanged bytes cached across reopen, changed bytes and profiles are reprocessed',()=>withPath(async path=>{
 let store=openLibraryStore(path),calls=0;
 const extract=async()=>{calls++;return {sections:[{text:'Nokia battery '+calls,locator:{type:'page',number:1}}],status:'unverified_document_text',ocrReport:{unresolved:[],errors:[]}};};
 const item={source,title:'Book',bytes:Buffer.from('%PDF-test'),format:'pdf',approved:true};
 try{
  const first=await indexApprovedBytes(store,item,{extract});
  assert.equal(first.cached,false);
  store.close();store=openLibraryStore(path);
  const second=await indexApprovedBytes(store,item,{extract});
  assert.equal(second.cached,true);assert.equal(first.documentId,second.documentId);assert.equal(calls,1);
  await assert.rejects(indexApprovedBytes(store,{...item,approved:false},{extract}),/review required/);
  await indexApprovedBytes(store,{...item,bytes:Buffer.from('%PDF-changed')},{extract});
  await indexApprovedBytes(store,{...item,ocr:{languages:'eng'}},{extract});
  assert.equal(calls,3);
  assert.equal(store.stats().cachedReadings,3);
 }finally{store.close();}
}));
test('incomplete scans are indexed but never treated as completed cache entries',()=>withPath(async path=>{
 const store=openLibraryStore(path);
 let calls=0;
 try{
  const item={source,bytes:Buffer.from('%PDF-scan'),format:'pdf',approved:true};
  const partial=async()=>{calls++;return {sections:[{text:'partial document',locator:{type:'page',number:1}}],status:'unverified_document_text',ocrReport:{unresolved:[2],errors:[]}};};
  const r=await indexApprovedBytes(store,item,{extract:partial});
  assert.equal(r.complete,false);
  await indexApprovedBytes(store,item,{extract:partial});
  assert.equal(calls,2);assert.equal(store.stats().cachedReadings,0);
  assert.equal(store.stats().documents,1);
 }finally{store.close();}
}));
test('bad provenance fails before save; plain text search is injection-safe',()=>withPath(async path=>{
 const store=openLibraryStore(path);
 try{
  assert.throws(()=>store.saveDocument({...doc,chunks:[{...doc.chunks[0],ocrConfidence:200}]}),/OCR provenance/);
  assert.equal(store.stats().documents,0);
  await indexApprovedBytes(store,{source:'https://example.org/txt',bytes:Buffer.from('Привет Nokia 3310'),format:'txt',approved:true});
  assert.equal(store.search("Nokia'); DROP TABLE documents; --").length,1);
  assert.equal(store.search('привет').length,1);
  assert.equal(store.stats().documents,1);
 }finally{store.close();}
}));
test('refuses non-private file on reopen',()=>withPath(async path=>{
 const s=openLibraryStore(path);s.close();
 await chmod(path,0o644);
 assert.throws(()=>openLibraryStore(path),/private/);
}));
test('archive indexed results can be persisted without changing the existing API',()=>withPath(async path=>{
 const {ingestApprovedDocuments}=await import('./library-indexer.mjs');
 const store=openLibraryStore(path);
 try{
  const r=await ingestApprovedDocuments([{id:'book',name:'book.fb2',approved:true}],{store,reader:async()=>({source:'https://example.org/archive.fb2',sections:[{text:'Siemens archive',locator:{type:'section',number:1}}]})});
  assert.equal(r.errors.length,0);
  assert.equal(store.search('archive')[0].format,'fb2');
 }finally{store.close();}
}));
test('refuses an unrelated SQLite database without modifying it',()=>withPath(async path=>{
 const {DatabaseSync}=await import('node:sqlite');
 const db=new DatabaseSync(path);
 db.exec('CREATE TABLE unrelated(value TEXT)');
 db.close();await chmod(path,0o600);
 assert.throws(()=>openLibraryStore(path),/Not an empty research library/);
 const verify=new DatabaseSync(path,{readOnly:true});
 try{assert.equal(verify.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE name='documents'").get().n,0);}
 finally{verify.close();}
}));
