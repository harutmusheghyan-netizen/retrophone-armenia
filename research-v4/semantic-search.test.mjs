import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {indexDocument,searchIndex} from './document-index.mjs';
import {searchSemanticIndex,semanticSearch,groupSearchSources} from './semantic-search.mjs';
import {openLibraryStore} from './local-library-store.mjs';
import {createStoredLibrarySemanticSearchHandler} from './mcp-library.mjs';
function doc(host,text,page=1,title='Manual'){
 return indexDocument({source:'https://'+host+'/manual.pdf',title,format:'pdf',sections:[{text,locator:{type:'page',number:page}}]});
}
const english=doc('example.org','Nokia 3310 uses a rechargeable battery. See display section.',7);
const russian=doc('example.net','Nokia 3310 аккумулятор и экран.',4);
const armenian=doc('example.am','Nokia 3310 մարտկոց և էկրան։',9);
const wrong=doc('wrong.example','Nokia 3330 battery and display.',8);
const unrelated=doc('other.example','Nokia 3310 firmware update.',10);
const corpus=[english,russian,armenian,wrong,unrelated];
test('Russian and Armenian terms retrieve English evidence without literal query overlap',async()=>{
 const q='մարտկոց';
 assert.equal(searchIndex([english],q).length,0);
 const r=await searchSemanticIndex([english],q);
 assert.equal(r[0].locator.number,7);
 assert.equal(r[0].matchedConcepts[0].concept,'battery');
 assert.ok(r[0].matchedConcepts[0].matchedAliases.includes('battery'));
 assert.equal(r[0].status,'unverified_document_text');
 const full=await searchSemanticIndex(corpus,'аккумулятор');
 assert.equal(full[0].documentId,russian.id);
 assert.ok(full.some(x=>x.documentId===armenian.id));
});
test('model guard and concept coverage suppress wrong device and unrelated matches',async()=>{
 const r=await searchSemanticIndex(corpus,'Nokia 3310 մարտկոց էկրան');
 assert.equal(r.length,3);
 assert.ok(r.every(x=>x.documentId!==wrong.id&&x.documentId!==unrelated.id));
 assert.equal(r[0].documentId,armenian.id);
 assert.equal(r[0].matchedConcepts.length,2);
});
test('multiword concepts and unfamiliar terms have conservative behavior',async()=>{
 const d=doc('test.example','Repair manual for Siemens AX72.',2);
 const r=await searchSemanticIndex([d],'Siemens AX72 руководство по ремонту');
 assert.equal(r[0].matchedConcepts[0].concept,'service_manual');
 assert.deepEqual(await searchSemanticIndex([d],'unfindable'),[]);
 assert.equal((await searchSemanticIndex([d],'Siemens'))[0].matchMethod,'lexical');
 assert.deepEqual(await searchSemanticIndex([d],'и как'),[]);
});
test('bounded search and grouping never claims independent corroboration',async()=>{
 await assert.rejects(semanticSearch(async()=>[],'x'.repeat(501)),/Invalid/);
 let calls=0;
 await semanticSearch(async()=>{calls++;return [];},'battery camera');
 assert.equal(calls,3);
 const grouped=groupSearchSources(await searchSemanticIndex(corpus,'Nokia 3310 battery'));
 assert.equal(grouped.length,3);assert.ok(grouped.every(g=>g.independenceStatus==='unverified'));
});
test('SQLite and existing-style MCP semantic retrieval keep source and locator',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'semantic-'));
 const path=join(dir,'lib.sqlite');
 try{
  let store=openLibraryStore(path);
  for(const d of corpus)store.saveDocument(d);
  store.close();store=openLibraryStore(path,{readOnly:true});
  try{
   const handler=createStoredLibrarySemanticSearchHandler(store);
   const response=JSON.parse((await handler({query:'Nokia 3310 մարտկոց',limit:3})).content[0].text);
   assert.equal(response.results.length,3);
   assert.equal(response.results[0].source,armenian.source);
   assert.equal(response.results[0].locator.number,9);
   assert.equal(response.status,'unverified_document_text');
   assert.ok(response.results.some(x=>x.source===english.source));
  }finally{store.close();}
 }finally{await rm(dir,{recursive:true,force:true});}
});
