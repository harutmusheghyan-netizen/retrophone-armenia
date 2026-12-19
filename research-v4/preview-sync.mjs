// Manual, bounded push. Never creates a project, schema, schedule, or public API.
import {assertPreviewProjectRef,openPreviewPostgresLibrary} from './postgres-library.mjs';
import {fingerprintLibraryExport,normalizeLibraryExport} from './library-export.mjs';
const HASH=/^[a-f0-9]{64}$/;
const validIds=ids=>Array.isArray(ids)&&ids.length>0&&ids.length<=10&&ids.every(x=>typeof x==='string'&&HASH.test(x))&&new Set(ids).size===ids.length;
export async function preparePreviewSync(store,{projectRef,documentIds}){
 assertPreviewProjectRef(projectRef);
 if(!validIds(documentIds))throw Error('Select 1–10 distinct document IDs');
 const documents=[];
 for(const id of documentIds){
  const record=await store.exportDocument(id);
  if(!record||record.document.id!==id)throw Error('Local document unavailable');
  documents.push({id,sha256:fingerprintLibraryExport(record),approved:false,rightsNote:''});
 }
 return {version:1,projectRef,documents};
}
function validatePlan(plan){
 if(plan?.version!==1||!validIds(plan.documents?.map?.(d=>d?.id)))throw Error('Invalid sync manifest');
 assertPreviewProjectRef(plan.projectRef);
 for(const d of plan.documents)if(typeof d.sha256!=='string'||!HASH.test(d.sha256)||d.approved!==true||typeof d.rightsNote!=='string'||d.rightsNote.trim().length<10||d.rightsNote.length>1000)throw Error('Remote indexing requires individual rights approval');
}
export async function syncPreviewLibrary({local,manifest,pool,apply=false}){
 if(typeof apply!=='boolean')throw Error('Apply must be an explicit boolean');
 validatePlan(manifest);
 // Pre-read the precise approved record; no DB connection or upload in dry run.
 const records=[],results=[];
 for(const d of manifest.documents){
  try{
   const record=normalizeLibraryExport(await local.exportDocument(d.id));
   if(record.document.id!==d.id||fingerprintLibraryExport(record)!==d.sha256){results.push({id:d.id,state:'fingerprint_mismatch'});continue;}
   records.push({d,record});
  }catch{results.push({id:d.id,state:'local_unavailable_or_invalid'});}
 }
 // Fail the entire batch closed before remote access on any mismatch.
 if(results.length)return {mode:apply?'import':'preflight',projectRef:manifest.projectRef,results,blocked:true,publicationAllowed:false};
 if(!apply)return {mode:'preflight',projectRef:manifest.projectRef,results:records.map(({d,record})=>({id:d.id,state:'ready',chunks:record.chunks.length,sha256:d.sha256})),publicationAllowed:false};
 const remote=await openPreviewPostgresLibrary(pool,{projectRef:manifest.projectRef,write:true});
 for(const {d,record} of records){
  try{
   const r=await remote.importDocument(record,{approved:true});
   const verified=await remote.exportDocument(d.id);
   if(!verified||fingerprintLibraryExport(verified)!==d.sha256){results.push({id:d.id,state:'verification_failed'});break;}
   results.push({id:d.id,state:r.inserted?'inserted_verified':'existing_verified',sha256:d.sha256});
  }catch{results.push({id:d.id,state:'import_or_verification_failed'});break;}
 }
 return {mode:'import',projectRef:manifest.projectRef,results,complete:results.length===records.length&&results.every(r=>['inserted_verified','existing_verified'].includes(r.state)),publicationAllowed:false};
}
