// Private local batch import. Never downloads documents or changes a cloud database.
import {open,lstat,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {indexApprovedBytes} from './persistent-reader.mjs';
import {maxDocumentBytes} from './document-reader.mjs';
import {validateOcrOptions} from './ocr.mjs';
const HASH=/^[a-f0-9]{64}$/;
const FORMATS=new Set(['pdf','djvu','epub','fb2','txt']);
const MAX_BATCH=20, MAX_BYTES=100_000_000;
function checkSource(source){
 if(typeof source!=='string'||source.length>4096)return false;
 try{const u=new URL(source);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}
}
export function validateManifest(manifest){
 if(manifest?.version!==1||!Array.isArray(manifest.documents)||!manifest.documents.length||manifest.documents.length>MAX_BATCH)throw Error('Invalid batch manifest (1–20 documents)');
 const names=new Set();
 return manifest.documents.map(d=>{
  if(!d||typeof d.file!=='string'||d.file.length>240||d.file!==basename(d.file)||/[\\/\x00-\x1f]/.test(d.file)||d.file==='.'||d.file==='..'||names.has(d.file)||!FORMATS.has(d.format)||!d.file.toLowerCase().endsWith('.'+d.format)||!checkSource(d.source)||typeof d.title!=='string'||!d.title.trim()||d.title.length>1000||typeof d.sha256!=='string'||!HASH.test(d.sha256)||d.approved!==true||typeof d.rightsNote!=='string'||d.rightsNote.trim().length<10||d.rightsNote.length>1000)throw Error('Invalid entry or missing explicit rights review');
  names.add(d.file);
  if(d.encoding!==undefined&&d.format!=='txt')throw Error('Encoding is only for TXT');
  if(d.encoding!==undefined){if(typeof d.encoding!=='string'||d.encoding.length>40)throw Error('Invalid text encoding');new TextDecoder(d.encoding,{fatal:true});}
  const ocr=validateOcrOptions(d.ocr??false);
  if(ocr&&!['pdf','djvu'].includes(d.format))throw Error('Batch OCR is supported only for PDF and DjVu');
  return {...d,ocr:ocr??false};
 });
}
async function readExact(path,max){
 // O_NOFOLLOW blocks symlink substitution at open; O_NONBLOCK avoids hanging on FIFOs.
 const fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const st=await fd.stat();
  if(!st.isFile()||st.size<1||st.size>max)throw Error('Invalid file size or type');
  const b=Buffer.alloc(st.size+1);let n=0;
  while(n<b.length){const r=await fd.read(b,n,b.length-n,null);if(!r.bytesRead)break;n+=r.bytesRead;}
  if(n!==st.size)throw Error('File changed during read');
  return b.subarray(0,n);
 }finally{await fd.close();}
}
export async function importLocalBatch({directory,manifest,store,apply=false}){
 const entries=validateManifest(manifest);
 const root=await realpath(directory);
 const st=await lstat(root);
 if(!st.isDirectory()||(st.mode&0o077)!==0)throw Error('Use a private input directory (0700)');
 if(apply&&!store)throw Error('Explicit private library store required');
 const results=[];let total=0;
 for(const d of entries){
  const out={file:d.file,format:d.format,source:d.source,sha256:d.sha256};
  try{
   const max=Math.min(d.format==='txt'?2_000_000:maxDocumentBytes,MAX_BYTES-total);
   const bytes=await readExact(join(root,d.file),max);
   total+=bytes.length;
   if(createHash('sha256').update(bytes).digest('hex')!==d.sha256){results.push({...out,state:'digest_mismatch'});continue;}
   if(!apply){results.push({...out,state:'ready_for_import'});continue;}
   const r=await indexApprovedBytes(store,{bytes,source:d.source,title:d.title,format:d.format,approved:true,ocr:d.ocr,encoding:d.encoding??'utf-8'});
   results.push({...out,state:r.complete?(r.cached?'cached':'indexed'):'needs_review',documentId:r.documentId??null,ocrReport:r.ocrReport});
  }catch(e){
   results.push({...out,state:'failed',reason:/Parser unavailable/.test(e.message)?e.message:'file_or_extraction_failed'});
  }
 }
 return {mode:apply?'import':'preflight',results,publicationAllowed:false,...(apply?{library:store.stats()}:{})};
}
