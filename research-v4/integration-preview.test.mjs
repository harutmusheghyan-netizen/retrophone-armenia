import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {discoverInternational} from './international-discovery.mjs';
import {openPreviewPostgresLibrary} from './postgres-library.mjs';
import {registerResearchLibraryTools} from './mcp-register.mjs';
import {createLibraryPanel} from './panel-server.mjs';
const pgref='separate_preview_ref';
const source='https://example.org/book';
const id='a'.repeat(64);
test('four international providers are metadata-only and absent Europeana key skips network',async()=>{
 let calls=[];
 const fetcher=async u=>{
  calls.push(u.hostname);
  if(u.hostname==='www.loc.gov')return Response.json({results:[{title:'Manual',url:'https://www.loc.gov/item/1/'},{title:'Unsafe',url:'https://fake.test/'}]});
  if(u.hostname==='api.crossref.org')return Response.json({message:{items:[{title:['Journal'],DOI:'10.1234/sample',license:[{URL:'https://example.org/license'}]}]}});
  if(u.hostname==='openapi.bnf.fr')return new Response('<searchRetrieveResponse xmlns="http://www.loc.gov/zing/srw/"><records><record><recordData><dc xmlns="http://purl.org/dc/elements/1.1/"><title>Manuel</title><identifier>https://gallica.bnf.fr/ark:/12148/test</identifier><rights>public domain</rights></dc></recordData></record></records></searchRetrieveResponse>');
  if(u.hostname==='api.europeana.eu')return Response.json({items:[{title:['Book'],guid:'https://www.europeana.eu/item/test',rights:['CC0']}]});
  throw Error('Unexpected');
 };
 const a=await discoverInternational('test',{providers:['loc','crossref','gallica','europeana'],fetcher});
 assert.equal(a.candidates.length,3);assert.equal(a.skipped.length,1);assert.equal(calls.length,3);
 assert.ok(a.candidates.every(c=>c.downloadApproved===false&&c.status==='metadata_only'));
 const b=await discoverInternational('test',{providers:['europeana'],europeanaKey:'fixture',fetcher});
 assert.equal(b.candidates.length,1);
});
test('SRU XML entities are rejected and failures do not leak credentials',async()=>{
 const xml='<!DOCTYPE x [<!ENTITY external SYSTEM "file:///etc/passwd">]><x>&external;</x>';
 const r=await discoverInternational('test',{providers:['gallica','europeana'],europeanaKey:'very-secret-fixture',fetcher:async u=>{if(u.hostname==='openapi.bnf.fr')return new Response(xml);throw Error(u.href);}});
 assert.equal(r.candidates.length,0);assert.equal(r.errors.length,2);assert.ok(!JSON.stringify(r).includes('very-secret-fixture'));
});
function mockPool({bad=false,fail=false}={}){
 const calls=[];
 const query=async(sql,args=[])=>{
  calls.push({sql,args});
  if(sql.includes('preview_guard'))return {rows:[{environment:bad?'production':'preview',project_ref:pgref}]};
  if(sql.includes('WITH hits'))return {rows:[{id,source,title:'Manual',format:'txt',start_offset:0,body:'Nokia test',score:1.2}]};
  if(sql.includes('INSERT INTO research_library.documents'))return {rowCount:1};
  if(fail&&sql.includes('INSERT INTO research_library.chunks'))throw Error('fixture failure');
  return {rows:[],rowCount:1};
 };
 return {calls,query,connect:async()=>({query,release:()=>calls.push({sql:'RELEASE'})})};
}
test('preview adapter refuses production and missing guard; search parameterized',async()=>{
 await assert.rejects(openPreviewPostgresLibrary(mockPool(),{projectRef:'aikxbgixitaaatkmcols'}),/Separate Preview/);
 await assert.rejects(openPreviewPostgresLibrary(mockPool({bad:true}),{projectRef:pgref}),/guard mismatch/);
 const p=mockPool(),store=await openPreviewPostgresLibrary(p,{projectRef:pgref});
 const results=await store.search("Nokia' DROP");
 assert.equal(results[0].source,source);
 assert.deepEqual(p.calls.at(-1).args,[2,['nokia','drop'],20]);
 await assert.rejects(store.importDocument({}, {approved:true}),/writer/);
});
test('postgres import transaction commits or rolls back, with explicit approval',async()=>{
 const record={document:{id,source,title:'Manual',format:'txt'},chunks:[{document_id:id,start_offset:0,body:'Nokia 3310',locator:null}]};
 const p=mockPool(),store=await openPreviewPostgresLibrary(p,{projectRef:pgref,write:true});
 await assert.rejects(store.importDocument(record),/approval/);
 assert.equal((await store.importDocument(record,{approved:true})).inserted,true);
 assert.ok(p.calls.some(x=>x.sql==='COMMIT'));assert.equal(p.calls.at(-1).sql,'RELEASE');
 const q=mockPool({fail:true}),bad=await openPreviewPostgresLibrary(q,{projectRef:pgref,write:true});
 await assert.rejects(bad.importDocument(record,{approved:true}),/fixture failure/);assert.ok(q.calls.some(x=>x.sql==='ROLLBACK'));assert.equal(q.calls.at(-1).sql,'RELEASE');
});
test('SDK v1 registration gates every call and preserves read-only annotations',async()=>{
 const map=new Map(),server={registerTool:(name,config,handler)=>map.set(name,{config,handler})};
 const chain={min:()=>chain,max:()=>chain,int:()=>chain,optional:()=>chain};
 const z={string:()=>chain,number:()=>chain};
 let allowed=false,searches=0;
 const store={search:async()=>{searches++;return [];}};
 assert.throws(()=>registerResearchLibraryTools(server,{z,store}),/authorization/);
 const tools=registerResearchLibraryTools(server,{z,store,authorize:async()=>allowed});
 assert.equal(tools.length,3);
 const t=map.get('research_library_search');
 assert.equal(t.config.annotations.readOnlyHint,true);
 assert.equal((await t.handler({query:'x'},{})).isError,true);assert.equal(searches,0);
 allowed=true;assert.equal((await t.handler({query:'x'},{})).isError,undefined);assert.equal(searches,1);
});
async function freePort(){
 const s=createServer();s.listen(0,'127.0.0.1');await once(s,'listening');const port=s.address().port;await new Promise(r=>s.close(r));return port;
}
test('local panel serves assets, requires auth, prevents cross-origin mutation, returns real status',async()=>{
 const port=await freePort(),token='strong-local-fixture-token-12345',origin='http://127.0.0.1:'+port;
 const library={stats:()=>({documents:2,chunks:5}),search:()=>[]},queue={list:()=>[],stats:()=>({pending_review:1})};
 const server=createLibraryPanel({library,queue,token,port});
 server.listen(port,'127.0.0.1');await once(server,'listening');
 try{
  const auth='Basic '+Buffer.from('operator:'+token).toString('base64');
  assert.equal((await fetch(origin)).status,401);
  const page=await fetch(origin,{headers:{authorization:auth}});
  assert.equal(page.status,200);assert.match(await page.text(),/Research Library/);
  const status=await fetch(origin+'/api/status',{headers:{authorization:auth}});
  assert.equal((await status.json()).library.documents,2);
  const bad=await fetch(origin+'/api/approve',{method:'POST',headers:{authorization:auth,origin:'https://evil.test','content-type':'application/json','x-library-ui':'1'},body:'{}'});
  assert.equal(bad.status,403);
  const ok=await fetch(origin+'/api/search',{method:'POST',headers:{authorization:auth,origin,'content-type':'application/json','x-library-ui':'1'},body:JSON.stringify({query:'battery'})});
  assert.deepEqual(await ok.json(),{results:[]});
 }finally{await new Promise(r=>server.close(r));}
});
