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
  const payload=await status.json();assert.equal(payload.library.documents,2);assert.equal(payload.manualSources.length,8);assert.equal(payload.sources.length,9);
  const bad=await fetch(origin+'/api/approve',{method:'POST',headers:{authorization:auth,origin:'https://evil.test','content-type':'application/json','x-library-ui':'1'},body:'{}'});
  assert.equal(bad.status,403);
  const ok=await fetch(origin+'/api/search',{method:'POST',headers:{authorization:auth,origin,'content-type':'application/json','x-library-ui':'1'},body:JSON.stringify({query:'battery'})});
  assert.deepEqual(await ok.json(),{results:[]});
 }finally{await new Promise(r=>server.close(r));}
});

test('new DNB, NDL and Open Library adapters parse bounded metadata without granting rights',async()=>{
 const calls=[];
 const data=await discoverInternational('Siemens "manual" 日本',{providers:['dnb','ndl','openlibrary'],fetcher:async(u,options)=>{
  calls.push(u.hostname);assert.equal(options.redirect,'error');
  if(u.hostname==='services.dnb.de'){
   assert.equal(u.searchParams.get('recordSchema'),'MARC21-xml');
   assert.equal(u.searchParams.get('query'),'tit all "Siemens  manual  日本"');
   return new Response('<searchRetrieveResponse xmlns="http://www.loc.gov/zing/srw/"><records><record><recordData><record xmlns="http://www.loc.gov/MARC21/slim"><controlfield tag="001">123456789X</controlfield><datafield tag="245"><subfield code="a">Handbuch</subfield><subfield code="b">Siemens</subfield></datafield></record></recordData></record></records></searchRetrieveResponse>');
  }
  if(u.hostname==='ndlsearch.ndl.go.jp'){
   assert.equal(u.searchParams.get('title'),'Siemens "manual" 日本');
   return new Response('<rss version="2.0"><channel><item><title>携帯電話</title><link>https://ndlsearch.ndl.go.jp/books/R100000002-I123</link></item><item><title>bad</title><link>https://attacker.example/</link></item></channel></rss>');
  }
  return Response.json({docs:[{key:'/works/OL123W',title:'Manual',ebook_access:'public',ia:['manual','../bad','manual']},{key:'/works/OL124W',title:'Borrow only',ebook_access:'borrowable',ia:['restricted']},{key:'//evil.test/',title:'Bad'}]});
 }});
 assert.equal(calls.length,3);assert.equal(data.errors.length,0);assert.equal(data.candidates.length,4);
 assert.equal(data.candidates[0].url,'https://d-nb.info/123456789X');
 assert.equal(data.candidates[1].title,'携帯電話');
 assert.deepEqual(data.candidates[2].archiveIds,['manual']);
 assert.equal(data.candidates[3].archiveIds,undefined);
 assert.ok(data.candidates.every(x=>x.status==='metadata_only'&&!x.downloadApproved));
});
test('new XML adapters reject DTD declarations; healthy provider still returns data',async()=>{
 const r=await discoverInternational('manual',{providers:['dnb','ndl','openlibrary'],fetcher:async u=>u.hostname==='openlibrary.org'?Response.json({docs:[{key:'/works/OL1W',title:'Manual'}]}):new Response('<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///etc/passwd">]><rss>&x;</rss>')});
 assert.equal(r.errors.length,2);assert.equal(r.candidates.length,1);
});
test('archive inspection endpoint is authenticated and origin-gated',async()=>{
 const port=await freePort(),token='strong-local-fixture-token-12345',origin='http://127.0.0.1:'+port;
 const queue={list:()=>[],stats:()=>({})};let calls=0;
 const server=createLibraryPanel({library:{stats:()=>({}),search:()=>[]},queue,token,port,archiveInspect:async(q,id)=>{assert.equal(q,queue);assert.equal(id,'manual');calls++;return {status:'restricted',candidates:[]};}});
 server.listen(port,'127.0.0.1');await once(server,'listening');
 try{
  const req=(auth,from)=>fetch(origin+'/api/archive-inspect',{method:'POST',headers:{...(auth?{authorization:'Basic '+Buffer.from('operator:'+token).toString('base64')}:{}),origin:from,'x-library-ui':'1','content-type':'application/json'},body:JSON.stringify({id:'manual'})});
  assert.equal((await req(false,origin)).status,401);assert.equal((await req(true,'https://bad.example')).status,403);assert.equal(calls,0);
  const ok=await req(true,origin);assert.equal(ok.status,200);assert.equal((await ok.json()).status,'restricted');assert.equal(calls,1);
 }finally{await new Promise(r=>server.close(r));}
});

test('museum metadata and Korean opt-in connector never grant file approval',async()=>{
 const calls=[];
 const fetcher=async(u,opts)=>{
  calls.push(u.hostname);
  assert.equal(opts.redirect,'error');
  if(u.hostname==='collection.sciencemuseumgroup.org.uk'){
   assert.equal(u.searchParams.get('page[size]'),'10');
   return Response.json({data:[
    {type:'objects',attributes:{title:[{value:'Nokia 7110'}]},links:{self:'https://collection.sciencemuseumgroup.org.uk/objects/co8567095'}},
    {type:'documents',attributes:{name:'Service handbook'},links:{self:'https://collection.sciencemuseumgroup.org.uk/documents/cd123'}},
    {type:'people',attributes:{name:'Person'},links:{self:'https://collection.sciencemuseumgroup.org.uk/people/cp1'}},
    {type:'objects',attributes:{title:'Fake'},links:{self:'https://bad.example/'}}]});
  }
  assert.equal(u.searchParams.get('key'),'fixture-secret');
  assert.equal(u.searchParams.get('srchTarget'),'title');
  return new Response('<root><item><title_info>휴대전화</title_info><detail_link>/NL/contents/Nsearch.do?id=1</detail_link><org_link>https://download.invalid/manual.pdf</org_link><lic_text>Available</lic_text></item><item><title_info>Unsafe</title_info><detail_link>https://bad.example/</detail_link></item><item><title_info>Secret</title_info><detail_link>/NL/search/result.do?key=fixture-secret</detail_link></item></root>');
 };
 const a=await discoverInternational('Nokia',{providers:['smg','nlk'],fetcher});
 assert.deepEqual(calls,['collection.sciencemuseumgroup.org.uk']);assert.equal(a.candidates.length,2);assert.equal(a.skipped[0].provider,'nlk');
 const b=await discoverInternational('Nokia',{providers:['nlk'],nlkKey:'fixture-secret',fetcher});
 assert.equal(b.candidates.length,1);assert.equal(b.candidates[0].title,'휴대전화');
 assert.ok(!JSON.stringify(b).includes('fixture-secret'));assert.ok(!JSON.stringify(b).includes('download.invalid'));
 assert.ok([...a.candidates,...b.candidates].every(x=>!x.downloadApproved&&x.status==='metadata_only'));
});
test('manual source directory contains only official reference links, not download jobs',async()=>{
 const {manualSourceDirectory}=await import('./source-directory.mjs');
 assert.equal(manualSourceDirectory.length,8);
 assert.equal(new Set(manualSourceDirectory.map(x=>x.id)).size,8);
 for(const s of manualSourceDirectory){
  assert.equal(new URL(s.url).protocol,'https:');assert.equal(s.mode,'manual_reference');assert.equal(s.downloadApproved,false);
 }
});
