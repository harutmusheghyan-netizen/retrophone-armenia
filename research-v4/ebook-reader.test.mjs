import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {extractDocument} from './document-reader.mjs';
import {readArchiveDocument} from './archive-binary.mjs';
import {indexDocument,searchIndex} from './document-index.mjs';
import {ingestApprovedDocuments} from './library-indexer.mjs';
import {createLibrarySearchHandler} from './mcp-library.mjs';
function has(tool){try{execFileSync('which',[tool]);return true;}catch{return false;}}
const fb2=Buffer.from('<?xml version="1.0"?><FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0"><body><section><title><p>Первый раздел</p></title><p>Siemens аккумулятор</p></section><section><p>մարտկոց Nokia</p></section></body></FictionBook>');
test('real FB2 extraction, multilingual indexing and section provenance',{skip:!has('python3')},async()=>{
 const r=await extractDocument(fb2,'fb2',{approved:true});
 assert.equal(r.sections.length,2);
 const d=indexDocument({source:'https://example.org/book.fb2',format:'fb2',sections:r.sections});
 assert.equal(searchIndex([d],'մարտկոց')[0].locator.number,2);
 assert.equal(searchIndex([d],'АККУМУЛЯТОР')[0].locator.number,1);
});
test('real EPUB ZIP extraction in spine order',{skip:!has('python3')},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'epub-test-'));
 try{
  const file=join(dir,'test.epub');
  execFileSync('python3',['-c',`import sys,zipfile
with zipfile.ZipFile(sys.argv[1],'w') as z:
 z.writestr('mimetype','application/epub+zip')
 z.writestr('META-INF/container.xml','<container><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>')
 z.writestr('OPS/book.opf','<package><manifest><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>')
 z.writestr('OPS/b.xhtml','<html><body><p>Motorola second</p><script>ignore me</script></body></html>')
 z.writestr('OPS/a.xhtml','<html><body><p>Nokia first</p></body></html>')
`,file]);
  const r=await extractDocument(await readFile(file),'epub',{approved:true});
  assert.equal(r.sections[0].text,'Nokia first');
  assert.equal(r.sections[1].text,'Motorola second');
  assert.equal(r.sections[1].locator.label,'OPS/b.xhtml');
 }finally{await rm(dir,{recursive:true,force:true});}
});
function pdf(){
 const stream='BT /F1 18 Tf 30 100 Td (Nokia 3310 battery) Tj ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'];
 let result='%PDF-1.4\n',offsets=[0];
 for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(result));result+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
 const xref=Buffer.byteLength(result);
 return Buffer.from(result+'xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
}
test('real PDF extraction and page provenance',{skip:!has('pdftotext')},async()=>{
 const r=await extractDocument(pdf(),'pdf',{approved:true});
 assert.match(r.sections[0].text,/Nokia 3310 battery/);
 assert.deepEqual(r.sections[0].locator,{type:'page',number:1});
});
test('DJVU preserves physical page positions across blank pages',async()=>{
 const r=await extractDocument(Buffer.from('AT&TFORMdummy'),'djvu',{approved:true,run:async(tool,args)=>{
  assert.equal(tool,'djvused');assert.match(args[0],/document\.djvu$/);
  return args[2]==='n'?'3\n':'\fSecond\fThird\f';
 }});
 assert.deepEqual(r.sections.map(x=>x.locator.number),[2,3]);
});
test('DJVU refuses mismatched page break counts',async()=>{
 await assert.rejects(extractDocument(Buffer.from('AT&TFORMdummy'),'djvu',{approved:true,run:async(_,args)=>args[2]==='n'?'3\n':'First\fThird\f'}),/page count and text positions disagree/);
});
test('blank PDF signals OCR requirement without fabricating facts',async()=>{
 const r=await extractDocument(pdf(),'pdf',{approved:true,run:async()=> '\f'});
 assert.equal(r.status,'needs_ocr');
});
test('reject wrong signature and unapproved input',async()=>{
 await assert.rejects(extractDocument(pdf(),'pdf'),/review required/);
 await assert.rejects(extractDocument(fb2,'pdf',{approved:true}),/signature/);
});
test('reject XML entities',{skip:!has('python3')},async()=>{
 await assert.rejects(extractDocument(Buffer.from('<!DOCTYPE FictionBook [<!ENTITY x SYSTEM "file:///etc/passwd">]><FictionBook>&x;</FictionBook>'),'fb2',{approved:true}),/Extraction failed/);
});
test('binary download rejects outside redirects and approval failures',async()=>{
 await assert.rejects(readArchiveDocument('book','book.pdf'),/review required/);
 await assert.rejects(readArchiveDocument('book','book.pdf',{approved:true,fetcher:async()=>new Response(null,{status:302,headers:{location:'https://example.org/book.pdf'}})}),/Unsafe redirect/);
});
test('mixed library ingestion delegates approved formats and MCP remains read-only',async()=>{
 const item={id:'book',name:'book.fb2',approved:true};
 const r=await ingestApprovedDocuments([item,item,{...item,approved:false}],{reader:async()=>({source:'https://example.org/book.fb2',sections:[{text:'Nokia battery',locator:{type:'section',number:1}}]})});
 assert.equal(r.documents.length,1);assert.equal(r.errors.length,1);
 const handler=createLibrarySearchHandler(async()=>r.documents);
 const answer=JSON.parse((await handler({query:'battery'})).content[0].text);
 assert.equal(answer.results[0].locator.number,1);
 assert.equal(answer.status,'unverified_document_text');
 await assert.rejects(handler({query:'battery',limit:100}),/Invalid/);
});
