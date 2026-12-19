import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,symlink,chmod} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {importLocalBatch,validateManifest} from './batch-import.mjs';
import {openLibraryStore} from './local-library-store.mjs';
import {createStoredLibrarySearchHandler,createStoredLibrarySemanticSearchHandler} from './mcp-library.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function entry(file,bytes){return {file,format:file.split('.').pop(),title:'Original synthetic parser fixture',source:'https://example.org/'+file,sha256:hash(bytes),approved:true,rightsNote:'Original self-generated test text; no third-party book content.'};}
async function run(fn){const dir=await mkdtemp(join(tmpdir(),'research-batch-'));try{return await fn(dir);}finally{await rm(dir,{recursive:true,force:true});}}
function has(tool){try{execFileSync('which',[tool]);return true;}catch{return false;}}
function pdf(){
 const stream='BT /F1 18 Tf 30 100 Td (Nokia 3310 battery) Tj ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'];
 let result='%PDF-1.4\n',offsets=[];
 for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(result));result+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
 return Buffer.from(result+'xref\n0 6\n0000000000 65535 f \n'+offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+Buffer.byteLength(result)+'\n%%EOF\n');
}
test('real PDF, EPUB, FB2 and TXT files pass the offline batch and persistent MCP search end to end',{skip:!has('pdftotext')||!has('python3')},()=>run(async dir=>{
 const p=pdf(),f=Buffer.from('<FictionBook><body><section><p>Nokia 3310 аккумулятор</p></section></body></FictionBook>'),t=Buffer.from('Nokia 3310 repair manual');
 await writeFile(join(dir,'book.pdf'),p);await writeFile(join(dir,'book.fb2'),f);await writeFile(join(dir,'book.txt'),t);
 const ep=join(dir,'book.epub');
 execFileSync('python3',['-I','-c',`import zipfile,sys
with zipfile.ZipFile(sys.argv[1],"w") as z:
 z.writestr("mimetype","application/epub+zip")
 z.writestr("META-INF/container.xml",'<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>')
 z.writestr("book.opf",'<package><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>')
 z.writestr("a.xhtml",'<html><body><p>Nokia 3310 մարտկոց</p></body></html>')
`,ep]);
 const {readFile}=await import('node:fs/promises');
 const manifest={version:1,documents:[entry('book.pdf',p),entry('book.fb2',f),entry('book.txt',t),entry('book.epub',await readFile(ep))]};
 const preview=await importLocalBatch({directory:dir,manifest});assert.equal(preview.results.length,4);assert.ok(preview.results.every(r=>r.state==='ready_for_import'));
 const path=join(dir,'lib.sqlite');let store=openLibraryStore(path);
 try{
  const result=await importLocalBatch({directory:dir,manifest,store,apply:true});
  assert.ok(result.results.every(x=>x.state==='indexed'));assert.equal(result.library.documents,4);assert.equal(result.library.cachedReadings,4);assert.equal(result.publicationAllowed,false);
  const again=await importLocalBatch({directory:dir,manifest,store,apply:true});assert.ok(again.results.every(x=>x.state==='cached'));assert.equal(again.library.documents,4);
 }finally{store.close();}
 store=openLibraryStore(path,{readOnly:true});
 try{
  const exact=createStoredLibrarySearchHandler(store),semantic=createStoredLibrarySemanticSearchHandler(store);
  const e=JSON.parse((await exact({query:'մարտկոց'})).content[0].text);
  assert.equal(e.results[0].format,'epub');assert.equal(e.results[0].locator.label,'a.xhtml');
  const s=JSON.parse((await semantic({query:'Nokia 3310 մարտկոց'})).content[0].text);
  assert.ok(s.results.some(x=>x.format==='pdf'&&x.locator.number===1));assert.ok(s.results.some(x=>x.format==='fb2'));assert.ok(s.results.every(x=>x.status==='unverified_document_text'));
 }finally{store.close();}
}));
test('batch preflight rejects unreviewed entries, path traversal, duplicates and mismatched digests',()=>run(async dir=>{
 const b=Buffer.from('original fixture'),d=entry('safe.txt',b);await writeFile(join(dir,d.file),b);
 for(const bad of [{...d,approved:false},{...d,rightsNote:''},{...d,file:'../safe.txt'},{...d,source:'https://user:pass@example.org/a'}])assert.throws(()=>validateManifest({version:1,documents:[bad]}),/Invalid entry/);
 assert.throws(()=>validateManifest({version:1,documents:[d,d]}),/Invalid entry/);
 await symlink(join(dir,d.file),join(dir,'linked.txt'));
 const manifest={version:1,documents:[{...d,sha256:'0'.repeat(64)},entry('linked.txt',b)]};
 const r=await importLocalBatch({directory:dir,manifest});assert.equal(r.results[0].state,'digest_mismatch');assert.equal(r.results[1].state,'failed');
 await chmod(dir,0o755);await assert.rejects(importLocalBatch({directory:dir,manifest}),/private/);
}));
test('CLI preflight creates no database and explicit apply uses private manifest',()=>run(async dir=>{
 const b=Buffer.from('Original Nokia test');await writeFile(join(dir,'test.txt'),b);
 const p=join(dir,'manifest.json');await writeFile(p,JSON.stringify({version:1,documents:[entry('test.txt',b)]}),{mode:0o600});
 const cli=new URL('./batch-import-cli.mjs',import.meta.url).pathname;
 const args=[cli,dir,p];
 const pre=JSON.parse(execFileSync(process.execPath,args,{encoding:'utf8'}));assert.equal(pre.mode,'preflight');assert.equal(pre.library,undefined);
 const db=join(dir,'lib.sqlite');const result=JSON.parse(execFileSync(process.execPath,[...args,'--apply',db],{encoding:'utf8'}));assert.equal(result.library.documents,1);
}));
