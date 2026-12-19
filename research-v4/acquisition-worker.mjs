// Explicitly invoked local worker. All approvals are per exact metadata revision.
import {discoverArchiveBooks,inspectArchiveItem,revalidateArchiveCandidate,downloadReviewedArchive} from './archive-acquisition.mjs';
import {indexApprovedBytes} from './persistent-reader.mjs';
export async function discoverIntoQueue(queue,query,options={}){
 const result=await discoverArchiveBooks(query,options);
 return {...result,queued:result.candidates.map(c=>queue.enqueue(c))};
}
export async function inspectIntoQueue(queue,id,options={}){
 const result=await inspectArchiveItem(id,options);
 return {...result,queued:result.candidates.map(c=>queue.enqueue(c))};
}
export async function runAcquisitionBatch(queue,library,{fetcher=fetch,maxJobs=2,ocr=false,encoding='utf-8',index=indexApprovedBytes}={}){
 if(!Number.isInteger(maxJobs)||maxJobs<1||maxJobs>5)throw Error('Invalid job limit');
 const outcomes=[];
 for(let i=0;i<maxJobs;i++){
  const job=queue.claim();
  if(!job)break;
  try{
   const check=await revalidateArchiveCandidate(job.candidate,{fetcher});
   if(check.status==='changed'){
    const revised=queue.enqueue(check.candidate);
    outcomes.push({...revised,reason:'metadata_changed_requires_review'});continue;
   }
   if(check.status==='blocked'){
    outcomes.push(queue.finish(job,'blocked',{error:check.reason}));continue;
   }
   const bytes=await downloadReviewedArchive(check.candidate,{approvedFingerprint:job.approvedFingerprint,fetcher});
   const c=check.candidate;
   const result=await index(library,{bytes,source:c.source,title:c.title,format:c.format,approved:true,ocr,encoding});
   outcomes.push(queue.finish(job,result.complete?'indexed':'needs_ocr',{result}));
  }catch(e){
   const error=String(e.message??e).slice(0,500);
   const terminal=/Unsafe redirect|Unexpected .*content|digest or size mismatch|Operator rights review required|Invalid document signature|Response too large/.test(error);
   outcomes.push(queue.finish(job,terminal?'blocked':'retry',{error}));
  }
 }
 return {outcomes,queue:queue.stats(),publicationAllowed:false};
}
