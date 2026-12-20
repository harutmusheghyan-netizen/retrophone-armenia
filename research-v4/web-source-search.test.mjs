import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createLibraryPanel} from './panel-server.mjs';
import {searchOpenWeb} from './web-source-search.mjs';
const fixture=({badPage=false}={})=>{
 const calls=[];
 const fetcher=async(url,opts)=>{
  calls.push({url,opts});assert.equal(url.origin,'https://en.wikipedia.org');
  if(url.searchParams.has('list'))return Response.json({query:{search:[{pageid:42,url:'https://example.invalid/ignored'}]}});
  assert.equal(url.searchParams.get('pageids'),'42');
  return Response.json({query:{pages:[{pageid:badPage?41:42,title:'Nokia Example',extract:'Nokia Example: see also other uses.\nNokia Example was introduced at a test exhibition.',revisions:[{revid:44}]}]}});
 };
 return {calls,fetcher};
};
test('wiki search reads plain text from a fixed endpoint and returns revision link',async()=>{
 const {calls,fetcher}=fixture();
 const result=await searchOpenWeb('Nokia Example',{language:'en',fetcher});
 assert.deepEqual(result.errors,[]);assert.match(result.results[0].text,/introduced/);
 assert.equal(result.results[0].source,'https://en.wikipedia.org/wiki/Special:PermanentLink/44');
 assert.equal(result.results[0].status,'unverified_web_text');
 assert.equal(calls.length,2);assert.equal(calls[0].opts.credentials,'omit');assert.equal(calls[0].opts.redirect,'error');
});
test('unknown language does not send requests; failure and no matches are distinguishable',async()=>{
 const {calls,fetcher}=fixture({badPage:true});
 await assert.rejects(searchOpenWeb('Nokia',{language:'other.example',fetcher}),/Invalid web search/);
 assert.equal(calls.length,0);
 assert.equal((await searchOpenWeb('Nokia',{language:'en',fetcher})).errors.length,1);
 assert.deepEqual(await searchOpenWeb('Nokia',{language:'en',fetcher:async()=>Response.json({query:{search:[]}})}),{results:[],errors:[]});
 assert.equal((await searchOpenWeb('Nokia',{language:'en',fetcher:async()=>new Response(' '.repeat(512001))})).errors.length,1);
});
test('local searches do not call the external provider; web route requires operator and explicit action',async()=>{
 const {calls,fetcher}=fixture(),token='test-only-operator-token-for-preview';
 const s=createLibraryPanel({library:{search:()=>[]},queue:{},port:19731,token,webSearch:(q,o)=>searchOpenWeb(q,{...o,fetcher})});
 s.listen(19731,'127.0.0.1');await once(s,'listening');
 try{
  const url='http://127.0.0.1:19731',headers={'content-type':'application/json',origin:url,'x-library-ui':'1'};
  const body=JSON.stringify({query:'Nokia',language:'en'});
  assert.equal((await fetch(url+'/api/web-search',{method:'POST',headers,body})).status,401);
  headers.authorization='Basic '+Buffer.from('operator:'+token).toString('base64');
  assert.equal((await fetch(url+'/api/web-search',{method:'POST',headers:{...headers,origin:'http://localhost:19731'},body})).status,403);
  assert.equal((await fetch(url+'/api/search',{method:'POST',headers,body})).status,200);
  assert.equal(calls.length,0);
  const r=await fetch(url+'/api/web-search',{method:'POST',headers,body});
  assert.equal(r.status,200);assert.equal((await r.json()).results.length,1);assert.equal(calls.length,2);
 }finally{await new Promise(r=>s.close(r));}
});

test('web excerpts favor matching phrases over separate words',async()=>{
 const fetcher=async u=>u.searchParams.has('list')?Response.json({query:{search:[{pageid:42}]}}):Response.json({query:{pages:[{pageid:42,title:'Example',revisions:[{revid:44}],extract:'The Wright brothers took a flight that was not the first. It was a long journey by the Wright brothers.\nThe Wright brothers made the first flight in this test on the official trial date.'}]}});
 const r=await searchOpenWeb('Wright brothers first flight',{language:'en',fetcher});
 assert.match(r.results[0].text,/made the first flight/);
});
