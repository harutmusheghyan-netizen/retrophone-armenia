import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {latentSearch} from './latent-search.mjs';
import {indexDocument} from './document-index.mjs';
import {openLibraryStore} from './local-library-store.mjs';
function available(){try{execFileSync('python3',['-I','-c','import sklearn,numpy'],{stdio:'ignore'});return true;}catch{return false;}}
function passage(n,text){return {documentId:String(n),source:'https://example.org/'+n,title:'',format:'pdf',start:0,text,locator:{type:'page',number:n+1}};}
const sample=[
 passage(0,'charger charging cable power adapter'),
 passage(1,'cable power adapter connector socket'),
 passage(2,'connector socket cable adapter'),
 passage(3,'ocean deep fish aquatic coral'),
 passage(4,'ocean marine aquatic reef fish'),
 passage(5,'marine coral aquatic reef ocean')
];
test('local LSA finds a related passage without the query word',{skip:!available()},async()=>{
 const r=await latentSearch(sample,'charging');
 assert.ok(r.some(c=>c.documentId==='1'||c.documentId==='2'),JSON.stringify(r));
 assert.ok(r.every(c=>c.documentId!=='3'&&c.documentId!=='4'&&c.documentId!=='5'));
 assert.ok(r.every(c=>c.status==='unverified_document_text'&&c.matchMethod==='latent_lsa'));
 assert.deepEqual(await latentSearch(sample,'nonsenseunknownword'),[]);
});
test('LSA validates corpus limits and preserves model guards',{skip:!available()},async()=>{
 await assert.rejects(latentSearch(sample.slice(0,2),'charging'),/3–500/);
 const c=sample.map((x,i)=>({...x,text:(i===0?'Nokia 3310 ':i===1?'Nokia 3330 ':'')+x.text}));
 const hits=await latentSearch(c,'Nokia 3310 charging');
 assert.ok(hits.length>0);
 assert.ok(hits.every(r=>r.text.includes('3310')));
});
test('SQLite corpus includes full evidence and refuses undersized corpus',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'retro-lsa-db-')),path=join(dir,'lib.sqlite');
 const store=openLibraryStore(path);
 try{
  assert.throws(()=>store.latentCorpus(),/3–500/);
  for(const c of sample)store.saveDocument(indexDocument({source:c.source,title:c.title,format:c.format,sections:[{text:c.text,locator:c.locator}]}));
  assert.equal(store.latentCorpus().length,6);
  assert.ok(store.latentCorpus().every(x=>x.locator.type==='page'));
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});
