import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {inspectArchiveItem,discoverArchiveBooks,recognizedLicense,downloadReviewedArchive} from './archive-acquisition.mjs';
import {openArchiveQueue} from './archive-queue.mjs';
import {openLibraryStore} from './local-library-store.mjs';
import {discoverIntoQueue,inspectIntoQueue,runAcquisitionBatch} from './acquisition-worker.mjs';
const bytes=Buffer.from('Nokia sample documentation\nBattery capacity: 123 mAh');
const digest=createHash('sha1').update(bytes).digest('hex');
const license='https://creativecommons.org/licenses/by/4.0/';
const metadata=()=>({metadata:{identifier:'manual',title:'Fictional manual',licenseurl:license},files:[{name:'manual.txt',size:String(bytes.length),sha1:digest},{name:'private.txt',size:'20',sha1:digest,private:'true'},{name:'unknown.mobi',size:'20',sha1:digest}]});
function fake({meta=metadata(),download=bytes,redirect=false}={}){
 let downloads=0,requests=0;
 const fetcher=async(url,opts)=>{
  requests++;
  const u=new URL(url);
  assert.equal(u.hostname,'archive.org');
  if(u.pathname==='/advancedsearch.php')return Response.json({response:{docs:[{identifier:'manual'},{identifier:'manual'},{identifier:'../bad'}]}});
  if(u.pathname==='/metadata/manual')return Response.json(meta);
  if(u.pathname==='/download/manual/manual.txt'){
   downloads++;assert.equal(opts.redirect,'manual');
   if(redirect)return new Response(null,{status:302,headers:{location:'https://example.com/book'}});
   return new Response(download,{headers:{'content-type':'text/plain'}});
  }
  throw Error('Unexpected request');
 };
 return {fetcher,get downloads(){return downloads;},get requests(){return requests;}};
}
async function temp(fn){
 const dir=await mkdtemp(join(tmpdir(),'archive-queue-'));
 try{return await fn(join(dir,'queue.sqlite'),join(dir,'library.sqlite'));}finally{await rm(dir,{recursive:true,force:true});}
}
test('discovery identifies recognized licence candidates but excludes private/unsupported files',async()=>{
 const f=fake();const r=await discoverArchiveBooks('Nokia service manual',{fetcher:f.fetcher});
 assert.equal(r.itemsScanned,1);assert.equal(r.candidates.length,1);assert.equal(r.candidates[0].approvalEligible,true);
 assert.equal(f.downloads,0);
 assert.equal(recognizedLicense('http://creativecommons.org/publicdomain/zero/1.0/'),'https://creativecommons.org/publicdomain/zero/1.0/');
 for(const l of ['https://creativecommons.org.evil.test/licenses/by/4.0/','https://creativecommons.org/licenses/by-nc/4.0/','https://creativecommons.org/licenses/by-nd/4.0/','unknown'])assert.equal(recognizedLicense(l),null);
});
test('access restriction and unknown rights fail safely',async()=>{
 const meta=metadata();meta.metadata['access-restricted-item']='true';
 const a=await inspectArchiveItem('manual',{fetcher:fake({meta}).fetcher});
 assert.equal(a.status,'restricted');assert.equal(a.candidates.length,0);
 delete meta.metadata['access-restricted-item'];delete meta.metadata.licenseurl;
 const b=await inspectArchiveItem('manual',{fetcher:fake({meta}).fetcher});
 assert.equal(b.candidates[0].approvalEligible,false);
 await assert.rejects(downloadReviewedArchive(b.candidates[0],{approvedFingerprint:b.candidates[0].fingerprint}),/review required/);
});
test('persistent queue requires approval and indexes an authorized unchanged file exactly once',()=>temp(async(q,l)=>{
 const f=fake(),library=openLibraryStore(l);let queue=openArchiveQueue(q);
 try{
  const d=await discoverIntoQueue(queue,'Nokia',{fetcher:f.fetcher});
  const c=d.candidates[0];
  assert.equal(queue.stats().pending_review,1);
  assert.equal((await runAcquisitionBatch(queue,library,{fetcher:f.fetcher})).outcomes.length,0);
  assert.equal(f.downloads,0);
  assert.throws(()=>queue.approve(c.key,'bad','reviewed original rights'),/review required/);
  queue.approve(c.key,c.fingerprint,'Reviewed document rights in test fixture');
  queue.close();queue=openArchiveQueue(q);
  const result=await runAcquisitionBatch(queue,library,{fetcher:f.fetcher});
  assert.equal(result.outcomes[0].state,'indexed');
  assert.equal(library.search('documentation').length,1);
  assert.equal(f.downloads,1);
  await discoverIntoQueue(queue,'Nokia',{fetcher:f.fetcher});
  assert.equal((await runAcquisitionBatch(queue,library,{fetcher:f.fetcher})).outcomes.length,0);
  assert.equal(f.downloads,1);assert.equal(library.stats().documents,1);
 }finally{queue.close();library.close();}
}));
test('metadata changes invalidate approval before any document download',()=>temp(async(q,l)=>{
 const initial=fake(),queue=openArchiveQueue(q),library=openLibraryStore(l);
 try{
  const c=(await discoverIntoQueue(queue,'Nokia',{fetcher:initial.fetcher})).candidates[0];
  queue.approve(c.key,c.fingerprint,'Reviewed rights in test fixture');
  const meta=metadata();meta.metadata.licenseurl='https://creativecommons.org/licenses/by-sa/4.0/';
  const changed=fake({meta});
  const result=await runAcquisitionBatch(queue,library,{fetcher:changed.fetcher});
  assert.equal(result.outcomes[0].reason,'metadata_changed_requires_review');
  assert.equal(queue.get(c.key).approvedFingerprint,null);
  assert.equal(queue.get(c.key).state,'pending_review');assert.equal(changed.downloads,0);
 }finally{queue.close();library.close();}
}));
test('download rejects external redirect and bad digest',async()=>{
 const c=(await inspectArchiveItem('manual',{fetcher:fake().fetcher})).candidates[0];
 await assert.rejects(downloadReviewedArchive(c,{approvedFingerprint:c.fingerprint,fetcher:fake({redirect:true}).fetcher}),/Unsafe redirect/);
 await assert.rejects(downloadReviewedArchive(c,{approvedFingerprint:c.fingerprint,fetcher:fake({download:Buffer.alloc(bytes.length,65)}).fetcher}),/digest or size mismatch/);
});
test('worker blocks a newly restricted file rather than fetching bytes',()=>temp(async(q,l)=>{
 const queue=openArchiveQueue(q),library=openLibraryStore(l);
 try{
  const c=(await discoverIntoQueue(queue,'Nokia',{fetcher:fake().fetcher})).candidates[0];
  queue.approve(c.key,c.fingerprint,'Reviewed rights in test fixture');
  const meta=metadata();meta.metadata['access-restricted-item']=true;
  const f=fake({meta});
  const r=await runAcquisitionBatch(queue,library,{fetcher:f.fetcher});
  assert.equal(r.outcomes[0].state,'blocked');assert.equal(f.downloads,0);
 }finally{queue.close();library.close();}
}));
test('retry backoff, lease fencing and three-attempt limit survive restarts',()=>temp(async(q)=>{
 const c=(await inspectArchiveItem('manual',{fetcher:fake().fetcher})).candidates[0];
 let queue=openArchiveQueue(q);
 try{
  queue.enqueue(c,0);queue.approve(c.key,c.fingerprint,'Reviewed rights test fixture',0);
  const first=queue.claim(1);
  assert.equal(queue.claim(2),null);
  queue.finish(first,'retry',{error:'HTTP 429',now:10});
  assert.equal(queue.claim(60009),null);
  queue.close();queue=openArchiveQueue(q);
  const second=queue.claim(60010);assert.equal(second.attempts,2);
  assert.throws(()=>queue.finish(first,'indexed',{now:60011}),/Stale/);
  queue.finish(second,'retry',{now:60020});
  const third=queue.claim(360020);assert.equal(third.attempts,3);
  queue.finish(third,'retry',{now:360030});
  assert.equal(queue.get(c.key).state,'failed');
  assert.equal(queue.claim(99999999),null);
 }finally{queue.close();}
}));
test('expired lease may be reclaimed, old worker cannot mark success',()=>temp(async(q)=>{
 const c=(await inspectArchiveItem('manual',{fetcher:fake().fetcher})).candidates[0],queue=openArchiveQueue(q);
 try{
  queue.enqueue(c,0);queue.approve(c.key,c.fingerprint,'Reviewed rights test fixture',0);
  const a=queue.claim(0),b=queue.claim(31*60000);
  assert.equal(b.attempts,2);
  assert.throws(()=>queue.finish(a,'indexed',{now:31*60000+1}),/Stale/);
 }finally{queue.close();}
}));
test('MCP queue status exposes counts only, no caller-controlled approval',()=>temp(async(q)=>{
 const {createLibraryAcquisitionStatusHandler}=await import('./mcp-library.mjs');
 const queue=openArchiveQueue(q);
 try{
  const c=(await inspectArchiveItem('manual',{fetcher:fake().fetcher})).candidates[0];
  queue.enqueue(c);
  const handler=createLibraryAcquisitionStatusHandler(queue);
  const result=JSON.parse((await handler({})).content[0].text);
  assert.deepEqual(result,{queue:{pending_review:1},publicationAllowed:false});
  await assert.rejects(handler({approve:c.key}),/Invalid/);
 }finally{queue.close();}
}));

test('exact archive ID bridge only inspects metadata, requires review and rejects restricted items',()=>temp(async(q,l)=>{
 const f=fake(),queue=openArchiveQueue(q),library=openLibraryStore(l);
 try{
  const result=await inspectIntoQueue(queue,'manual',{fetcher:f.fetcher});
  assert.equal(result.candidates.length,1);assert.equal(queue.stats().pending_review,1);assert.equal(f.requests,1);assert.equal(f.downloads,0);
  assert.equal((await runAcquisitionBatch(queue,library,{fetcher:f.fetcher})).outcomes.length,0);
  await inspectIntoQueue(queue,'manual',{fetcher:f.fetcher});assert.equal(queue.stats().pending_review,1);
  const meta=metadata();meta.metadata['access-restricted-item']='true';
  const restricted=await inspectIntoQueue(queue,'manual',{fetcher:fake({meta}).fetcher});
  assert.equal(restricted.status,'restricted');assert.deepEqual(restricted.queued,[]);
  await assert.rejects(inspectIntoQueue(queue,'../bad',{fetcher:f.fetcher}),/Invalid archive item/);
 }finally{queue.close();library.close();}
}));
