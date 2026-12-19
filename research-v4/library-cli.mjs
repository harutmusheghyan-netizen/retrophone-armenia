// Local operator CLI. Never use against the production database.
import {readFile,stat} from 'node:fs/promises';
import {openLibraryStore} from './local-library-store.mjs';
import {indexApprovedBytes} from './persistent-reader.mjs';
import {maxDocumentBytes} from './document-reader.mjs';
import {semanticSearch} from './semantic-search.mjs';
import {latentSearch} from './latent-search.mjs';
const usage=`Usage:
 node research-v4/library-cli.mjs ingest DB FILE HTTPS_SOURCE FORMAT --approved [--ocr eng+rus+hye] [--from-page N] [--max-pages N]
 node research-v4/library-cli.mjs search DB "query"
 node research-v4/library-cli.mjs semantic DB "query"
 node research-v4/library-cli.mjs latent DB "query"
 node research-v4/library-cli.mjs stats DB
 node research-v4/library-cli.mjs export DB DOCUMENT_ID
Use --approved only for documents whose access and indexing rights have been reviewed.
Database must be in a private directory outside the repository.`;
function options(args){
 const out={approved:false};let i=0;
 while(i<args.length){
  const arg=args[i++];
  if(arg==='--approved')out.approved=true;
  else if(['--ocr','--from-page','--max-pages'].includes(arg)){
   const value=args[i++];if(!value||value.startsWith('--'))throw Error('Missing option value');
   out.ocr??={};
   if(arg==='--ocr')out.ocr.languages=value;
   else out.ocr[arg==='--from-page'?'fromPage':'maxPages']=Number(value);
  }else throw Error('Unknown option');
 }
 return out;
}
async function main(){
 const [cmd,path,...args]=process.argv.slice(2);
 if(!path||!['ingest','search','semantic','latent','stats','export'].includes(cmd))throw Error(usage);
 if(cmd==='ingest'){
  const [file,source,format,...rest]=args;
  const opts=options(rest);
  if(!opts.approved||!file||!source||!format)throw Error(usage);
  const info=await stat(file);
  if(!info.isFile()||info.size<1||info.size>maxDocumentBytes)throw Error('Invalid file size');
  const bytes=await readFile(file);
  const store=openLibraryStore(path);
  try{return await indexApprovedBytes(store,{bytes,source,format,title:file.split(/[\\/]/).pop(),...opts});}
  finally{store.close();}
 }
 if((cmd==='stats'&&args.length!==0)||(cmd!=='stats'&&args.length!==1))throw Error(usage);
 const store=openLibraryStore(path,{readOnly:true});
 try{
  if(cmd==='stats')return store.stats();
  if(cmd==='search')return store.search(args[0]);
  if(cmd==='semantic')return await semanticSearch((q,n)=>store.search(q,n),args[0]);
  if(cmd==='latent')return await latentSearch(store.latentCorpus(),args[0]);
  return store.exportDocument(args[0]);
 }finally{store.close();}
}
try{console.log(JSON.stringify(await main(),null,2));}
catch(e){console.error(e.message);process.exitCode=1;}
