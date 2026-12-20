import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {adaptiveSourceSearch,planAdaptiveSearch} from './adaptive-source-search.mjs';
import {createLibraryPanel} from './panel-server.mjs';

test('route initial queries to fixed sources by topic in RU, HY and EN',()=>{
 assert.equal(planAdaptiveSearch('Научная статья про radio waves').steps[0].provider,'crossref');
 assert.equal(planAdaptiveSearch('Գտիր գիրք Alice Wonderland').steps[0].provider,'wikisource');
 assert.equal(planAdaptiveSearch('archive of Wright brothers flight').steps[0].provider,'loc');
 assert.equal(planAdaptiveSearch('Nokia 9000 manual').intent,'technology');
 assert.equal(planAdaptiveSearch('Mount Aragats').steps[0].provider,'wikipedia');
 assert.equal(planAdaptiveSearch('գիրք').steps[0].provider,'wikisource');
 assert.throws(()=>planAdaptiveSearch('A'.repeat(201)));
 assert.throws(()=>planAdaptiveSearch('test',{language:['en']}));
});
test('retain a catalog fallback as metadata when the digital library has no text',async()=>{
 const r=await adaptiveSourceSearch('book Alice Wonderland',{
  catalog:async(q,o)=>{assert.equal(q,'Alice Wonderland');assert.deepEqual(o.providers,['openlibrary']);return {candidates:[{title:'Alice in Wonderland',url:'https://openlibrary.org/works/OL138052W'}]};},
  wikisource:async()=>({results:[],errors:[]})
 });
 assert.equal(r.attempts.length,2);assert.equal(r.results[0].kind,'catalog_metadata');
 assert.equal(r.results[0].status,'metadata_only');assert.equal(r.results[0].text,undefined);
});
test('reject an unrelated first result, simplify and switch language for one retry',async()=>{
 const calls=[];
 const r=await adaptiveSourceSearch('Ո՞ր տարում թողարկվեց Nokia 9000 Communicator',{
  wiki:async(q,o)=>{calls.push([q,o.language]);return {results:[o.language==='hy'?{title:'Other brand',text:'Unrelated result'}:{title:'Nokia 9000 Communicator',text:'Released in 1996',kind:'web_text'}],errors:[]};},
  catalog:async()=>{assert.fail('Unexpected provider');}
 });
 assert.equal(calls[0][1],'hy');assert.deepEqual(calls[1],['Nokia 9000 Communicator','en']);
 assert.deepEqual(r.attempts.map(i=>i.outcome),['no_match','match']);
 assert.equal(r.results[0].kind,'web_text');
});
test('switch providers after an outage and stop after two attempts',async()=>{
 let calls=0;
 const r=await adaptiveSourceSearch('paper quantum optics experiment',{
  catalog:async()=>{calls++;throw Error('provider error');},
  wiki:async()=>{calls++;return {results:[],errors:[]};}
 });
 assert.equal(calls,2);assert.equal(r.results.length,0);
 assert.deepEqual(r.attempts.map(x=>x.outcome),['unavailable','no_match']);
 assert.deepEqual(r.errors.map(x=>x.provider),['crossref']);
});
test('HTTP entry point requires auth and leaves ordinary local lookup offline',async()=>{
 const free=createServer();free.listen(0,'127.0.0.1');await once(free,'listening');const port=free.address().port;await new Promise(r=>free.close(r));
 const token='test-only-operator-token-1234';let calls=0;
 const s=createLibraryPanel({library:{search:()=>[]},queue:{},port,token,adaptiveSearch:async(q,o)=>{
  calls++;return adaptiveSourceSearch(q,{...o,wikisource:async()=>({results:[],errors:[]}),catalog:async()=>({candidates:[{title:'Alice Wonderland',url:'https://openlibrary.org/works/OL138052W'}]})});
 }});
 s.listen(port,'127.0.0.1');await once(s,'listening');
 try{
  const origin='http://127.0.0.1:'+port,headers={origin,'content-type':'application/json','x-library-ui':'1'};
  const init={method:'POST',headers,body:JSON.stringify({query:'book Alice Wonderland',language:'en'})};
  assert.equal((await fetch(origin+'/api/adaptive-search',init)).status,401);
  headers.authorization='Basic '+Buffer.from('operator:'+token).toString('base64');
  assert.equal((await fetch(origin+'/api/search',init)).status,200);assert.equal(calls,0);
  const answer=await fetch(origin+'/api/adaptive-search',init);assert.equal(answer.status,200);
  assert.equal((await answer.json()).results[0].provider,'openlibrary');assert.equal(calls,1);
 }finally{await new Promise(r=>s.close(r));}
});

test('English catalog titles can start with Gutenberg; a quote goes to Wikisource',()=>{
 assert.deepEqual(planAdaptiveSearch('book Alice Wonderland',{gutenbergEnabled:true}).steps.map(s=>s.provider),['gutenberg','wikisource']);
 assert.deepEqual(planAdaptiveSearch('"curiouser and curiouser"',{gutenbergEnabled:true}).steps.map(s=>s.provider),['wikisource','openlibrary']);
});
