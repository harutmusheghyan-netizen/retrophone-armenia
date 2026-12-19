// Explicit local CLI; preflight is default and never creates an SQLite database.
import {open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {openLibraryStore} from './local-library-store.mjs';
import {importLocalBatch,validateManifest} from './batch-import.mjs';
async function main(){
 const [dir,path,flag,db,...rest]=process.argv.slice(2);
 if(!dir||!path||rest.length||(flag!==undefined&&(flag!=='--apply'||!db)))throw Error('Usage: node research-v4/batch-import-cli.mjs PRIVATE_DIRECTORY MANIFEST.json [--apply PRIVATE_LIBRARY.sqlite]');
 const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 let manifest;
 try{
  const st=await f.stat();if(!st.isFile()||st.size<1||st.size>128000||(st.mode&0o077)!==0)throw Error('Manifest must be a private regular file (0600)');
  const bytes=Buffer.alloc(st.size+1);let n=0;
  while(n<bytes.length){const {bytesRead}=await f.read(bytes,n,bytes.length-n,null);if(!bytesRead)break;n+=bytesRead;}
  if(n!==st.size)throw Error('Manifest changed during read');
  manifest=JSON.parse(bytes.subarray(0,n).toString('utf8'));
 }finally{await f.close();}
 validateManifest(manifest);
 const store=flag?openLibraryStore(db):undefined;
 try{
  const result=await importLocalBatch({directory:dir,manifest,apply:flag==='--apply',store});
  console.log(JSON.stringify(result,null,2));
  if(result.results.some(r=>!['ready_for_import','indexed','cached'].includes(r.state)))process.exitCode=2;
 }finally{store?.close();}
}
try{await main();}catch(e){console.error(e.message);process.exitCode=1;}
