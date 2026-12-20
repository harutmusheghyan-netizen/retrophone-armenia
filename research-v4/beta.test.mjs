import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,stat,chmod,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {initializeBeta,startBeta} from './beta.mjs';
import {inspectBetaRuntime} from './beta-doctor.mjs';
import {openLibraryStore} from './local-library-store.mjs';
import {indexApprovedBytes} from './persistent-reader.mjs';
async function freePort(){const s=createServer();s.listen(0,'127.0.0.1');await once(s,'listening');const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function temp(fn){const dir=await mkdtemp(join(tmpdir(),'research-beta-'));try{return await fn(dir);}finally{await rm(dir,{recursive:true,force:true});}}
test('doctor reports only available parser/OCR tools and never returns raw paths or output',async()=>{
 const calls=[];
 const caps=await inspectBetaRuntime({runner:async(name,args)=>{calls.push(name);return {available:name!=='djvused',output:name==='tesseract'?'List of available languages in /private/path (2):\neng\nhye\n':''};}});
 assert.equal(calls.length,6);assert.equal(caps.sqlite,true);assert.equal(caps.formats.djvu,false);assert.deepEqual(caps.ocr.languages,['eng','hye']);assert.equal(caps.ocr.djvu,false);assert.ok(!JSON.stringify(caps).includes('/private/path'));
});
test('Beta init is idempotent, creates private data, preserves token and previously indexed records',()=>temp(async dir=>{
 const a=await initializeBeta(dir),token=await readFile(a.tokenFile,'utf8');
 assert.equal(token.length,65);assert.equal(a.library.documents,0);
 for(const name of ['operator.token','library.sqlite','acquisition.sqlite'])assert.equal((await stat(join(dir,name))).mode&0o777,0o600);
 const store=openLibraryStore(join(dir,'library.sqlite'));
 try{await indexApprovedBytes(store,{source:'https://example.org/test',title:'Original test fixture',format:'txt',approved:true,bytes:Buffer.from('Nokia 3310 battery')});}finally{store.close();}
 const b=await initializeBeta(dir);assert.equal(b.library.documents,1);assert.equal(await readFile(b.tokenFile,'utf8'),token);assert.equal(b.token,undefined);
}));
test('Beta launch binds loopback, gates status and shows persisted result and actual diagnostics',()=>temp(async dir=>{
 const init=await initializeBeta(dir),token=(await readFile(init.tokenFile,'utf8')).trim(),store=openLibraryStore(join(dir,'library.sqlite'));
 try{await indexApprovedBytes(store,{source:'https://example.org/fixture',title:'Original fixture',format:'txt',approved:true,bytes:Buffer.from('Nokia 3310 battery')});}finally{store.close();}
 const port=await freePort(),app=await startBeta(dir,{port});
 try{
  assert.equal(app.server.address().address,'127.0.0.1');
  const auth='Basic '+Buffer.from('operator:'+token).toString('base64');
  assert.equal((await fetch(app.url+'/api/status')).status,401);
  const status=await fetch(app.url+'/api/status',{headers:{authorization:auth}}).then(r=>r.json());
  assert.equal(status.library.documents,1);assert.equal(status.library.chunks,1);assert.equal(status.capabilities.release,'4.0-beta.1');
  assert.ok(!JSON.stringify(status).includes(token));
  const found=await fetch(app.url+'/api/search',{method:'POST',headers:{authorization:auth,origin:app.url,'x-library-ui':'1','content-type':'application/json'},body:JSON.stringify({query:'Nokia 3310 մարտկոց'})}).then(r=>r.json());
  assert.equal(found.results[0].source,'https://example.org/fixture');assert.equal(found.results[0].status,'unverified_document_text');
 }finally{await app.close();await app.close();}
}));
test('Beta refuses unsafe directory or token permissions and symlink token',()=>temp(async dir=>{
 const p=await initializeBeta(dir);
 await chmod(p.tokenFile,0o644);await assert.rejects(initializeBeta(dir),/Unsafe token/);await chmod(p.tokenFile,0o600);
 await chmod(dir,0o755);await assert.rejects(initializeBeta(dir),/private/);await chmod(dir,0o700);
 await rm(p.tokenFile);await symlink(join(dir,'library.sqlite'),p.tokenFile);
 await assert.rejects(initializeBeta(dir));await assert.rejects(startBeta(dir,{port:8765}));
}));

test('doctor can report DjVu OCR even without Poppler and requires the rasterizer',async()=>{
 const mock=name=>({available:name!=='pdftotext'&&name!=='pdftoppm',output:name==='tesseract'?'rus\nhye\n':''});
 const a=await inspectBetaRuntime({runner:async name=>mock(name)});
 assert.deepEqual(a.ocr,{pdf:false,djvu:true,languages:['rus','hye']});
 const b=await inspectBetaRuntime({runner:async name=>name==='ddjvu'?{available:false,output:''}:mock(name)});
 assert.deepEqual(b.ocr,{pdf:false,djvu:false,languages:[]});
});
