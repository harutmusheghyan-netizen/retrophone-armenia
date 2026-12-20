// Offline worker only. Install Python 3, Poppler and DjVuLibre locally.
// Run native parsers as a low-privilege account in a restricted worker, not in production.
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateOcrOptions,recognizeScannedPage} from './ocr.mjs';
const exec=promisify(execFile);
const XML=fileURLToPath(new URL('./ebook-xml.py',import.meta.url));
export const maxDocumentBytes=25_000_000;
const MAX_TEXT=2_000_000;
const accepted=new Set(['pdf','djvu','epub','fb2']);
function hasSignature(data,format){
 if(format==='pdf')return data.subarray(0,5).toString()==='%PDF-';
 if(format==='djvu')return data.subarray(0,8).toString()==='AT&TFORM';
 if(format==='epub')return data.subarray(0,4).equals(Buffer.from([80,75,3,4]));
 return true; // strict XML/root check in worker
}
async function command(tool,args){
 try{return (await exec(tool,args,{timeout:30000,maxBuffer:16_000_000,encoding:'utf8',killSignal:'SIGKILL',...(tool==='tesseract'?{env:{...process.env,OMP_THREAD_LIMIT:'1'}}:{})})).stdout;}
 catch(e){if(e.code==='ENOENT')throw Error('Parser unavailable: '+tool);if(e.killed)throw Error('Extraction timed out: '+tool);throw Error('Extraction failed: '+tool);}
}
export async function extractDocument(bytes,format,{approved=false,run=command,ocr=false}={}){
 if(approved!==true)throw Error('Access and rights review required');
 const ocrOptions=validateOcrOptions(ocr);
 format=String(format).toLowerCase();
 if(!accepted.has(format))throw Error('Unsupported format');
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>maxDocumentBytes)throw Error('Invalid document size');
 const data=Buffer.from(bytes);
 if(!hasSignature(data,format))throw Error('Invalid document signature');
 const dir=await mkdtemp(join(tmpdir(),'retro-research-'));
 try{
  const file=join(dir,'document.'+format);
  await writeFile(file,data,{mode:0o600});
  let sections;
  if(format==='epub'||format==='fb2')sections=JSON.parse(await run('python3',['-I',XML,format,file]));
  else {
   // Unlike djvutxt, djvused preserves the slots of pages without text.
   let expectedPages;
   if(format==='djvu'){
    const count=(await run('djvused',[file,'-e','n'])).trim();
    if(!/^[1-9]\d{0,3}$/.test(count)||Number(count)>2000)throw Error('Invalid DjVu page count');
    expectedPages=Number(count);
   }
   const raw=await (format==='pdf'?run('pdftotext',['-enc','UTF-8',file,'-']):run('djvused',[file,'-e','select; print-pure-txt']));
   const pages=raw.split('\f');
   if(pages.at(-1)==='')pages.pop();
   if(expectedPages!==undefined&&pages.length!==expectedPages)throw Error('DjVu page count and text positions disagree');
   sections=pages.map((text,i)=>({text:(format==='djvu'?text.replace(/[\x0b\x1d-\x1f]/g,' '):text).trim(),locator:{type:'page',number:i+1}}));
  }
  if(!Array.isArray(sections)||sections.length>2000||sections.some(s=>typeof s.text!=='string'||!s.locator))throw Error('Invalid extraction');
  // Blank pages in a mixed scan are OCR candidates; nonempty text is never overwritten.
  const ocrReport={requested:!!ocrOptions,attempted:0,recognized:0,unresolved:[],errors:[]};
  const ocrAttemptedPages=[];
  if(format==='pdf'||(format==='djvu'&&ocrOptions)){
   for(const section of sections){
    if(section.text.trim())continue;
    const page=section.locator.number;
    if(!ocrOptions||page<ocrOptions.fromPage||ocrReport.attempted>=ocrOptions.maxPages){ocrReport.unresolved.push(page);continue;}
    ocrReport.attempted++;ocrAttemptedPages.push(page);
    try{
     const result=await recognizeScannedPage({file,dir,page,languages:ocrOptions.languages,run,format});
     if(result.text.trim()){
      Object.assign(section,result,{extractionMethod:'ocr',ocrLanguages:ocrOptions.languages});
      ocrReport.recognized++;
     }else ocrReport.unresolved.push(page);
    }catch(e){ocrReport.unresolved.push(page);ocrReport.errors.push({page,error:String(e.message??e)});}
   }
  }else if(format==='djvu'&&!sections.some(s=>s.text.trim())){
   ocrReport.unresolved=sections.map(section=>section.locator.number);
  }
  const count=sections.reduce((n,s)=>n+Array.from(s.text).length,0);
  if(count>MAX_TEXT)throw Error('Extracted text limit exceeded');
  const readable=sections.filter(s=>s.text.trim());
  return {format,contentSha256:createHash('sha256').update(data).digest('hex'),sections:readable,status:readable.length?'unverified_document_text':'needs_ocr',ocrReport,...(['pdf','djvu'].includes(format)?{pageCount:sections.length,ocrAttemptedPages}:{})};
 }finally{await rm(dir,{recursive:true,force:true});}
}
