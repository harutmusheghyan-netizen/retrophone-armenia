// Explicit local operator CLI. Never point at production storage.
import {openArchiveQueue} from './archive-queue.mjs';
import {openLibraryStore} from './local-library-store.mjs';
import {discoverIntoQueue,runAcquisitionBatch} from './acquisition-worker.mjs';
const usage=`Usage:
 node research-v4/acquisition-cli.mjs discover QUEUE_DB "query"
 node research-v4/acquisition-cli.mjs list QUEUE_DB [state]
 node research-v4/acquisition-cli.mjs approve QUEUE_DB KEY FINGERPRINT "document-specific rights review note"
 node research-v4/acquisition-cli.mjs run QUEUE_DB LIBRARY_DB [maxJobs] [ocrLanguages]
 node research-v4/acquisition-cli.mjs stats QUEUE_DB
Review original access/indexing rights before approving each specific file. No auto-approval.`;
async function main(){
 const [cmd,path,...args]=process.argv.slice(2);
 if(!path||!['discover','list','approve','run','stats'].includes(cmd))throw Error(usage);
 const queue=openArchiveQueue(path);
 try{
  if(cmd==='discover'&&args.length===1)return await discoverIntoQueue(queue,args[0]);
  if(cmd==='list'&&args.length<=1)return queue.list(args[0]);
  if(cmd==='stats'&&args.length===0)return queue.stats();
  if(cmd==='approve'&&args.length===3)return queue.approve(...args);
  if(cmd==='run'&&args.length>=1&&args.length<=3){
   if(path===args[0])throw Error('Use separate queue and library files');
   const library=openLibraryStore(args[0]);
   try{return await runAcquisitionBatch(queue,library,{maxJobs:args[1]===undefined?2:Number(args[1]),ocr:args[2]?{languages:args[2]}:false});}
   finally{library.close();}
  }
  throw Error(usage);
 }finally{queue.close();}
}
try{console.log(JSON.stringify(await main(),null,2));}
catch(e){console.error(e.message);process.exitCode=1;}
