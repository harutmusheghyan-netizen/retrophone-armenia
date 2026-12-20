import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {extractDocument} from './document-reader.mjs';
import {mergePagedExtractions,mergePdfExtractions} from './ocr.mjs';
import {indexDocument,searchIndex} from './document-index.mjs';
import {validateManifest} from './batch-import.mjs';
const fakeDjvu=Buffer.from('AT&TFORM fake');
const header='level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n';
function fixture({empty=false,fail=false}={}){
 const seen=[];
 return {seen,run:async(tool,args)=>{
  switch(tool){
   case 'djvused':return args[2]==='n'?'3':empty?'\f\f\f':'Native original text\f\f\f';
   case 'ddjvu':{
    const page=Number(args[1].split('=')[1]);seen.push(page);
    assert.equal(args[0],'-format=pgm');assert.equal(args[2],'-size=2500x2500');
    if(fail)throw Error('Renderer unavailable');
    await writeFile(args.at(-1),Buffer.from('P5 sample'));return '';
   }
   case 'tesseract':return header+'5\t1\t1\t1\t1\t1\t0\t0\t20\t10\t98\tճանապարհ\n';
   default:assert.fail('Unexpected process '+tool);
  }
 }};
}
test('DjVu OCR is opt-in, preserves native text, physical pages and per-batch limits',async()=>{
 const {seen,run}=fixture();
 const baseline=await extractDocument(fakeDjvu,'djvu',{approved:true,run});
 assert.deepEqual(seen,[]);assert.equal(baseline.sections.length,1);
 const first=await extractDocument(fakeDjvu,'djvu',{approved:true,run,ocr:{languages:'hye',maxPages:1}});
 assert.deepEqual(seen,[2]);assert.deepEqual(first.ocrReport.unresolved,[3]);assert.equal(first.sections[0].text,baseline.sections[0].text);
 assert.equal(first.sections[0].extractionMethod,undefined);assert.equal(first.sections[1].locator.number,2);
 assert.equal(first.sections[1].ocrLanguages,'hye');assert.equal(first.sections[1].extractionMethod,'ocr');
 const next=await extractDocument(fakeDjvu,'djvu',{approved:true,run,ocr:{languages:'hye',fromPage:3,maxPages:1}});
 assert.deepEqual(seen,[2,3]);assert.deepEqual(next.ocrReport.unresolved,[2]);
 const merged=mergePagedExtractions([first,next]);
 assert.deepEqual(merged.ocrReport.unresolved,[]);assert.deepEqual(merged.sections.map(s=>s.locator.number),[1,2,3]);
 assert.throws(()=>mergePdfExtractions([first,next]),/identity mismatch/);
 assert.throws(()=>mergePagedExtractions([first,{...next,contentSha256:'f'.repeat(64)}]),/identity mismatch/);
 const doc=indexDocument({format:'djvu',source:'https://example.org/book',sections:merged.sections});
 assert.equal(searchIndex([doc],'ճանապարհ')[0].locator.number,2);
});
test('missing rasterizer is reported only for affected pages, and scan-only no-OCR stays distinguishable',async()=>{
 let f=fixture({fail:true});
 const result=await extractDocument(fakeDjvu,'djvu',{approved:true,run:f.run,ocr:{maxPages:1}});
 assert.equal(result.sections.length,1);assert.deepEqual(result.ocrReport.unresolved,[2,3]);assert.equal(result.ocrReport.errors[0].page,2);
 f=fixture({empty:true});
 const empty=await extractDocument(fakeDjvu,'djvu',{approved:true,run:f.run});
 assert.equal(empty.status,'needs_ocr');assert.deepEqual(empty.ocrReport.unresolved,[1,2,3]);
});
test('approved batch manifests allow DjVu OCR but do not apply OCR to an ebook format',()=>{
 const file={file:'scan.djvu',format:'djvu',title:'Example scan',source:'https://example.org/file',sha256:'1'.repeat(64),approved:true,rightsNote:'Original local test scan approved for reading.',ocr:{languages:'rus',maxPages:2}};
 assert.equal(validateManifest({version:1,documents:[file]})[0].ocr.languages,'rus');
 assert.throws(()=>validateManifest({version:1,documents:[{...file,format:'epub',file:'scan.epub'}]}),/supported only for PDF and DjVu/);
});
