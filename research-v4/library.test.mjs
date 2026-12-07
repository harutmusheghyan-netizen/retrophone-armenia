import test from 'node:test';
import assert from 'node:assert/strict';
import {searchLibrary} from './library.mjs';
test('parallel discovery retains provenance and errors',async()=>{
 const r=await searchLibrary('Siemens service manual',{fetcher:async u=>{
 if(u.hostname==='archive.org')return {ok:true,json:async()=>({response:{docs:[{identifier:'manual',title:'Manual'}]}})};
 if(u.hostname==='openlibrary.org')return {ok:true,json:async()=>({docs:[{key:'/works/OL123W',title:'Book'}]})};
 return {ok:false,status:429};
 }});
 assert.equal(r.candidates.length,2);assert.equal(r.errors.length,1);
 assert.ok(r.candidates.every(x=>x.evidenceStatus==='unverified_metadata'));
});
