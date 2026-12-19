import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {indexDocument} from './document-index.mjs';
import {openLibraryStore} from './local-library-store.mjs';
import {normalizeLibraryExport,fingerprintLibraryExport} from './library-export.mjs';
import {preparePreviewSync,syncPreviewLibrary} from './preview-sync.mjs';
import {registerPreviewResearchLibrary} from './preview-mcp.mjs';
const ref='isolated_preview_fixture';
const doc=indexDocument({source:'https://example.org/manual',title:'Nokia 3310',format:'pdf',sections:[{text:'Nokia 3310 battery',locator:{type:'page',number:2,label:'Manual'},extractionMethod:'ocr',ocrConfidence:92,ocrLanguages:'eng'}]});
const record={document:{id:doc.id,source:doc.source,title:doc.title,format:doc.format},chunks:doc.chunks.map(c=>({document_id:doc.id,start_offset:c.start,body:c.text,locator:c.locator,section_offset:c.sectionOffset,extraction_method:c.extractionMethod,ocr_confidence:c.ocrConfidence,ocr_languages:c.ocrLanguages}))};
const fakeLocal={exportDocument:async()=>structuredClone(record)};
const approved=async()=>{const p=await preparePreviewSync(fakeLocal,{projectRef:ref,documentIds:[doc.id]});p.documents[0].approved=true;p.documents[0].rightsNote='Operator reviewed the rights for remote indexing in the test fixture';return p;};
// Stateful PostgreSQL protocol double. This never connects to an actual database.
function fakePg(){
 const pool={calls:[],doc:null,chunks:[],bad:false,corruptRead:false};
 let inTxn=false,old;
 pool.query=async (sql,args=[])=>{
  pool.calls.push({sql,args});
  if(sql==='BEGIN'){inTxn=true;old=[structuredClone(pool.doc),structuredClone(pool.chunks)];return {};}
  if(sql==='COMMIT'){inTxn=false;return {};}
  if(sql==='ROLLBACK'){[pool.doc,pool.chunks]=old;inTxn=false;return {};}
  if(sql.includes('preview_guard'))return {rows:[{environment:pool.bad?'production':'preview',project_ref:ref}]};
  if(sql.startsWith('INSERT INTO research_library.documents')){
   assert.ok(inTxn);if(pool.doc)return {rowCount:0};
   const [id,source,title,format]=args;pool.doc={id,source,title,format};return {rowCount:1};
  }
  if(sql.includes('INSERT INTO research_library.chunks')){assert.ok(inTxn);pool.chunks=JSON.parse(args[1]);return {rowCount:pool.chunks.length};}
  if(sql.includes('INSERT INTO research_library.terms')){assert.ok(inTxn);return {rowCount:1};}
  if(sql.startsWith('SELECT id,source,title,format'))return {rows:pool.doc?[structuredClone(pool.doc)]:[]};
  if(sql.startsWith('SELECT document_id,start_offset,body')){
   const chunks=structuredClone(pool.chunks);
   for(const c of chunks)if(c.ocr_confidence!=null)c.ocr_confidence=String(c.ocr_confidence);
   if(pool.corruptRead&&!inTxn)chunks[0].locator.number=99;
   return {rows:chunks};
  }
  if(sql.includes('WITH hits'))return {rows:pool.doc?[{...pool.doc,...pool.chunks[0],score:1}]:[]};
  throw Error('Unexpected query');
 };
 pool.connect=async()=>({query:pool.query,release:()=>{}});
 return pool;
}
test('canonical export preserves page/OCR provenance, normalizes PostgreSQL numeric and key order',()=>{
 const other=structuredClone(record);other.document.indexed_at='another time';other.chunks[0].ocr_confidence='92.0';other.chunks[0].locator={label:'Manual',number:2,type:'page'};
 assert.equal(fingerprintLibraryExport(other),fingerprintLibraryExport(record));
 other.chunks[0].locator.number=9;assert.notEqual(fingerprintLibraryExport(other),fingerprintLibraryExport(record));
 other.chunks[0].ocr_confidence=999;assert.throws(()=>normalizeLibraryExport(other),/OCR provenance/);
});
test('sync preflight is local only, blocks production, missing approval and altered records',async()=>{
 const plan=await approved(),pool=fakePg();
 const r=await syncPreviewLibrary({local:fakeLocal,manifest:plan,pool});assert.equal(r.results[0].state,'ready');assert.equal(pool.calls.length,0);
 await assert.rejects(syncPreviewLibrary({local:fakeLocal,manifest:{...plan,projectRef:'aikxbgixitaaatkmcols'},pool,apply:true}),/Separate Preview/);
 const unapproved=await preparePreviewSync(fakeLocal,{projectRef:ref,documentIds:[doc.id]});assert.equal(unapproved.documents[0].approved,false);
 await assert.rejects(syncPreviewLibrary({local:fakeLocal,manifest:unapproved,pool,apply:true}),/rights approval/);
 plan.documents[0].sha256='0'.repeat(64);
 const bad=await syncPreviewLibrary({local:fakeLocal,manifest:plan,pool,apply:true});assert.equal(bad.blocked,true);assert.equal(pool.calls.length,0);
});
test('SQLite export is copied, verified and idempotent through guarded Preview adapter double',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'research-sync-'));let local;
 try{
  local=openLibraryStore(join(dir,'library.sqlite'));local.saveDocument(doc);
  const plan=await preparePreviewSync(local,{projectRef:ref,documentIds:[doc.id]});
  plan.documents[0].approved=true;plan.documents[0].rightsNote='Specific reviewed remote index permission for test document';
  const pool=fakePg();
  const a=await syncPreviewLibrary({local,manifest:plan,pool,apply:true});assert.equal(a.complete,true);assert.equal(a.results[0].state,'inserted_verified');
  const b=await syncPreviewLibrary({local,manifest:plan,pool,apply:true});assert.equal(b.results[0].state,'existing_verified');
  assert.equal(pool.chunks[0].locator.number,2);assert.equal(pool.chunks[0].ocr_confidence,92);
  pool.chunks[0].locator.number=42;
  const c=await syncPreviewLibrary({local,manifest:plan,pool,apply:true});assert.equal(c.complete,false);assert.ok(pool.calls.some(x=>x.sql==='ROLLBACK'));
 }finally{local?.close();await rm(dir,{recursive:true,force:true});}
});
test('post-write discrepancy is reported, not labelled verified; no subsequent data writes',async()=>{
 const pool=fakePg();pool.corruptRead=true;
 const r=await syncPreviewLibrary({local:fakeLocal,manifest:await approved(),pool,apply:true});assert.equal(r.complete,false);assert.equal(r.results[0].state,'verification_failed');
});
test('MCP preview wrapper reads only guarded storage, denies unauthorized calls and guard changes',async()=>{
 const pool=fakePg();await syncPreviewLibrary({local:fakeLocal,manifest:await approved(),pool,apply:true});
 const map=new Map(),server={registerTool:(name,config,handler)=>map.set(name,{config,handler})},chain={min:()=>chain,max:()=>chain,int:()=>chain,optional:()=>chain},z={string:()=>chain,number:()=>chain};
 let allow=false;
 const list=await registerPreviewResearchLibrary(server,{pool,projectRef:ref,z,authorize:async()=>allow});
 assert.equal(list.length,3);assert.ok([...map.values()].every(x=>x.config.annotations.readOnlyHint));
 const handler=map.get('research_library_search').handler,query={query:'battery'};
 assert.equal((await handler(query,{})).isError,true);allow=true;
 const answer=JSON.parse((await handler(query,{})).content[0].text);assert.equal(answer.results[0].locator.number,2);assert.equal(answer.results[0].status,'unverified_document_text');
 pool.bad=true;assert.equal((await handler(query,{})).isError,true);
 await assert.rejects(registerPreviewResearchLibrary(server,{pool,projectRef:ref,z,authorize:async()=>true}),/guard mismatch/);
});

test('offline sync CLI prepares an unapproved manifest and checks approved fingerprints without a driver',async()=>{
 const {writeFile}=await import('node:fs/promises');
 const {execFileSync}=await import('node:child_process');
 const dir=await mkdtemp(join(tmpdir(),'research-sync-cli-'));
 try{
  const db=join(dir,'lib.sqlite'),store=openLibraryStore(db);store.saveDocument(doc);store.close();
  const cli=new URL('./preview-sync-cli.mjs',import.meta.url).pathname;
  const manifest=JSON.parse(execFileSync(process.execPath,[cli,'prepare',db,ref,doc.id],{encoding:'utf8'}));
  assert.equal(manifest.documents[0].approved,false);
  manifest.documents[0].approved=true;manifest.documents[0].rightsNote='Reviewed specific rights in test fixture';
  const path=join(dir,'sync.json');await writeFile(path,JSON.stringify(manifest),{mode:0o600});
  const result=JSON.parse(execFileSync(process.execPath,[cli,'check',db,path],{encoding:'utf8'}));
  assert.equal(result.mode,'preflight');assert.equal(result.results[0].state,'ready');assert.equal(result.publicationAllowed,false);
 }finally{await rm(dir,{recursive:true,force:true});}
});
