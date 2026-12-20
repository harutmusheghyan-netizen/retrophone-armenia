import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {extractDocument} from './document-reader.mjs';
import {parseTsv,validateOcrOptions,mergePdfExtractions} from './ocr.mjs';
import {indexDocument,searchIndex} from './document-index.mjs';
import {createLibrarySearchHandler} from './mcp-library.mjs';
import {ingestApprovedDocuments} from './library-indexer.mjs';
const header='level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n';
test('TSV preserves lines and confidence without treating confidence as verification',()=>{
 const r=parseTsv(header+'5\t1\t1\t1\t1\t1\t0\t0\t20\t10\t90\tNokia\n5\t1\t1\t1\t1\t2\t20\t0\t20\t10\t80\t3310\n5\t1\t1\t1\t2\t1\t0\t10\t20\t10\t70\tbattery\n');
 assert.deepEqual(r,{text:'Nokia 3310\nbattery',ocrConfidence:80});
 assert.deepEqual(parseTsv(header),{text:'',ocrConfidence:null});
 assert.throws(()=>parseTsv('recognized plain text, not TSV'),/Invalid Tesseract TSV/);
});
test('OCR is opt-in, validates languages and limits',()=>{
 assert.equal(validateOcrOptions(false),null);
 assert.deepEqual(validateOcrOptions({languages:'eng+rus+hye',maxPages:2}),{languages:'eng+rus+hye',maxPages:2,fromPage:1});
 assert.throws(()=>validateOcrOptions({maxPages:100}),/limit/);
 assert.throws(()=>validateOcrOptions({languages:'../../secret'}),/languages/);
});
function available(){
 try{
  for(const tool of ['pdftotext','pdftoppm','tesseract','python3'])execFileSync('which',[tool],{stdio:'ignore'});
  if(!execFileSync('tesseract',['--list-langs'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).split(/\r?\n/).includes('eng'))return false;
  execFileSync('python3',['-c','import PIL,reportlab'],{stdio:'ignore'});
  return true;
 }catch{return false;}
}
test('real mixed PDF: native page remains, OCR page gets searchable evidence, limit reported',{skip:!available()},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'retro-ocr-test-'));
 try{
  const file=join(dir,'mixed.pdf');
  execFileSync('python3',['-c',`import sys
from PIL import Image,ImageDraw,ImageFont
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
img=Image.new("RGB",(1600,600),"white")
font=ImageFont.truetype("DejaVuSans.ttf",72)
ImageDraw.Draw(img).text((80,180),"Nokia battery voltage",font=font,fill="black")
c=canvas.Canvas(sys.argv[1],pagesize=(800,300))
c.setFont("Helvetica",24)
c.drawString(40,220,"Original Siemens service manual")
c.showPage()
c.drawImage(ImageReader(img),0,0,width=800,height=300)
c.showPage()
c.drawImage(ImageReader(img),0,0,width=800,height=300)
c.showPage()
c.save()
`,file]);
  const bytes=await readFile(file);
  const noOcr=await extractDocument(bytes,'pdf',{approved:true});
  assert.deepEqual(noOcr.ocrReport.unresolved,[2,3]);
  assert.equal(noOcr.sections.length,1);
  const r=await extractDocument(bytes,'pdf',{approved:true,ocr:{languages:'eng',maxPages:1}});
  assert.equal(r.sections.length,2);
  assert.match(r.sections[0].text,/Original Siemens service manual/);
  assert.match(r.sections[1].text,/Nokia battery voltage/i);
  assert.equal(r.sections[1].locator.number,2);
  assert.equal(r.sections[1].extractionMethod,'ocr');
  assert.ok(r.sections[1].ocrConfidence>0);
  assert.deepEqual(r.ocrReport.unresolved,[3]);
  const resumed=await extractDocument(bytes,'pdf',{approved:true,ocr:{languages:'eng',maxPages:1,fromPage:3}});
  assert.equal(resumed.sections[1].locator.number,3);
  assert.deepEqual(resumed.ocrReport.unresolved,[2]);
  const merged=mergePdfExtractions([r,resumed]);
  assert.equal(merged.sections.length,3);
  assert.deepEqual(merged.ocrReport.unresolved,[]);
  assert.throws(()=>mergePdfExtractions([r,{...resumed,contentSha256:'0'.repeat(64)}]),/identity mismatch/);
  const doc=indexDocument({source:'https://example.org/manual.pdf',format:'pdf',sections:r.sections});
  const hit=searchIndex([doc],'voltage')[0];
  assert.equal(hit.locator.number,2);
  assert.equal(hit.extractionMethod,'ocr');
  const handler=createLibrarySearchHandler(async()=>[doc]);
  const payload=JSON.parse((await handler({query:'voltage'})).content[0].text);
  assert.equal(payload.results[0].ocrLanguages,'eng');
  assert.equal(payload.status,'unverified_document_text');
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('OCR tool failures are reported without discarding readable pages',async()=>{
 const r=await extractDocument(Buffer.from('%PDF-1.0 example'),'pdf',{approved:true,ocr:true,run:async tool=>{
  if(tool==='pdftotext')return 'Text page\f\f';
  throw Error('Parser unavailable: '+tool);
 }});
 assert.equal(r.sections.length,1);
 assert.deepEqual(r.ocrReport.unresolved,[2]);
 assert.match(r.ocrReport.errors[0].error,/unavailable/);
});
test('mixed ingestion passes OCR options and preserves diagnostics',async()=>{
 const r=await ingestApprovedDocuments([{id:'book',name:'b.pdf',approved:true,ocr:{languages:'eng'}}],{reader:async(id,name,options)=>{
  assert.equal(options.ocr.languages,'eng');
  return {source:'https://example.org/b.pdf',sections:[{text:'text',locator:{type:'page',number:1}}],ocrReport:{unresolved:[2]}};
 }});
 assert.deepEqual(r.diagnostics[0].ocrReport.unresolved,[2]);
 assert.equal(r.documents.length,1);
});

test('OCR enables TSV directly, without relying on an external language-directory config',async()=>{
 const r=await extractDocument(Buffer.from('%PDF-1.0 test'),'pdf',{approved:true,ocr:{languages:'hye'},run:async(tool,args)=>{
  if(tool==='pdftotext')return '\f';
  if(tool==='pdftoppm'){await writeFile(args.at(-1)+'.png',Buffer.from([1]));return '';}
  assert.equal(tool,'tesseract');
  assert.deepEqual(args.slice(-2),['-c','tessedit_create_tsv=1']);
  return header+'5\t1\t1\t1\t1\t1\t0\t0\t20\t10\t98\tԱշուն\n';
 }});
 assert.equal(r.sections[0].text,'Աշուն');
 assert.equal(r.sections[0].ocrLanguages,'hye');
});
