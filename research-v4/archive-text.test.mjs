import test from 'node:test';
import assert from 'node:assert/strict';
import {readArchiveText} from './archive-text.mjs';
test('legacy Cyrillic encoding and filename',async()=>{
 const r=await readArchiveText('manual','Инструкция.txt',{approved:true,encoding:'windows-1251',fetcher:async url=>{assert.ok(url.includes(encodeURIComponent('Инструкция.txt')));return new Response(Uint8Array.from([0xcf,0xf0,0xe8,0xe2,0xe5,0xf2]),{headers:{'content-type':'text/plain'}});}});
 assert.equal(r.text,'Привет');
});
test('reject unapproved access',async()=>assert.rejects(readArchiveText('manual','a.txt'),/review required/));
test('reject traversal',async()=>assert.rejects(readArchiveText('manual','../a.txt',{approved:true}),/Unsupported/));
test('reject excessive bytes',async()=>assert.rejects(readArchiveText('manual','a.txt',{approved:true,maxBytes:2,fetcher:async()=>new Response('abc')}),/too large/));
test('reject external redirects',async()=>assert.rejects(readArchiveText('manual','a.txt',{approved:true,fetcher:async()=>new Response(null,{status:302,headers:{location:'https://example.org/a.txt'}})}),/Unsafe redirect/));
