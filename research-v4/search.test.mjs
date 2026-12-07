import test from 'node:test';
import assert from 'node:assert/strict';
import {discover,searchBrave} from './search.mjs';
test('deduplicates and reports partial failure',async()=>{const r=await discover(['a','b','c'],{search:async q=>{if(q==='c')throw Error('offline');return [{url:'https://example.org',query:q}];}});assert.equal(r.candidates.length,1);assert.equal(r.status,'partial');});
test('provider parses results without live credentials',async()=>{const r=await searchBrave('Siemens A72',{apiKey:'test',fetcher:async()=>({ok:true,json:async()=>({web:{results:[{url:'https://example.org',title:'manual'}]}})})});assert.equal(r.length,1);});
test('missing key fails closed',async()=>{await assert.rejects(searchBrave('test',{apiKey:''}),/missing/);});
