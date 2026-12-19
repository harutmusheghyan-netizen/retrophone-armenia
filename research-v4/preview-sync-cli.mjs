// Offline-only operator commands. The application host injects the separately
// authorized TLS pool for an actual import; this CLI cannot contact Supabase.
import {open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {openLibraryStore} from './local-library-store.mjs';
import {preparePreviewSync,syncPreviewLibrary} from './preview-sync.mjs';
async function readManifest(path){
 const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const st=await f.stat();
  if(!st.isFile()||st.size<1||st.size>128000||(st.mode&0o077)!==0)throw Error('Use private manifest (0600)');
  const b=Buffer.alloc(st.size+1);let n=0;
  while(n<b.length){const {bytesRead}=await f.read(b,n,b.length-n,null);if(!bytesRead)break;n+=bytesRead;}
  if(n!==st.size)throw Error('Manifest changed during read');
  return JSON.parse(b.subarray(0,n).toString('utf8'));
 }finally{await f.close();}
}
async function main(){
 const [cmd,db,...args]=process.argv.slice(2);
 if(!db||!(cmd==='prepare'&&args.length>=2||cmd==='check'&&args.length===1))throw Error('Usage: preview-sync-cli.mjs prepare PRIVATE_DB PREVIEW_REF DOCUMENT_ID... | check PRIVATE_DB PRIVATE_MANIFEST');
 const local=openLibraryStore(db,{readOnly:true});
 try{
  const result=cmd==='prepare'?await preparePreviewSync(local,{projectRef:args[0],documentIds:args.slice(1)}):await syncPreviewLibrary({local,manifest:await readManifest(args[0])});
  console.log(JSON.stringify(result,null,2));
  if(result.blocked)process.exitCode=2;
 }finally{local.close();}
}
try{await main();}catch(e){console.error(e.message);process.exitCode=1;}
