import {open,lstat} from 'node:fs/promises';
import {constants} from 'node:fs';
import {basename,join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {maxDocumentBytes} from './document-reader.mjs';
import {openLibraryStore} from './local-library-store.mjs';
import {resumeBookOcr} from './resumable-ocr.mjs';

const exec=promisify(execFile);
async function assertLanguages(languages){
 let output;try{output=(await exec('tesseract',['--list-langs'],{timeout:4000,encoding:'utf8',maxBuffer:64000})).stdout;}
 catch{throw Error('Tesseract OCR unavailable; previous batches were kept');}
 const installed=new Set(output.split(/\r?\n/).map(s=>s.trim()));
 if(languages.split('+').some(l=>!installed.has(l)))throw Error('Requested OCR language data unavailable; previous batches were kept');
}
async function main(){
 const [root,path,source,format,...args]=process.argv.slice(2);
 if(!root||!path||!source||!['pdf','djvu'].includes(format)||!args.includes('--approved'))throw Error('Usage: node research-v4/ocr-resume-cli.mjs PRIVATE_BETA_DIR FILE HTTPS_SOURCE pdf|djvu --approved [--ocr LANG] [--batch-pages N] [--max-batches N]');
 let languages='eng',batchPages=5,maxBatches=2000;const seen=new Set();
 for(let i=0;i<args.length;i++){
  const a=args[i];if(seen.has(a))throw Error('Duplicate argument');seen.add(a);
  if(a==='--approved')continue;
  const v=args[++i];if(!v||v.startsWith('--'))throw Error('Missing option value');
  if(a==='--ocr')languages=v;
  else if(a==='--batch-pages')batchPages=Number(v);
  else if(a==='--max-batches')maxBatches=Number(v);
  else throw Error('Unknown OCR option');
 }
 const dir=await lstat(root);
 if(!dir.isDirectory()||dir.isSymbolicLink()||(dir.mode&0o077)!==0)throw Error('Use a private Beta directory (0700)');
 const file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 let bytes;
 try{
  const st=await file.stat();
  if(!st.isFile()||st.size<1||st.size>maxDocumentBytes)throw Error('Invalid OCR source file');
  const buffer=Buffer.alloc(st.size+1);let n=0;
  while(n<buffer.length){const {bytesRead}=await file.read(buffer,n,buffer.length-n,null);if(!bytesRead)break;n+=bytesRead;}
  if(n!==st.size)throw Error('OCR file changed while reading');
  bytes=buffer.subarray(0,n);
 }finally{await file.close();}
 const store=openLibraryStore(join(root,'library.sqlite'));
 try{
  const result=await resumeBookOcr({root,store,bytes,source,title:basename(path),format,approved:true,languages,batchPages,maxBatches,
   beforeOcr:assertLanguages,onCheckpoint:state=>process.stderr.write(JSON.stringify({checkpoint:state})+'\n')});
  console.log(JSON.stringify(result,null,2));
 }finally{store.close();}
}
try{await main();}catch(e){console.error(e.message);process.exitCode=1;}
