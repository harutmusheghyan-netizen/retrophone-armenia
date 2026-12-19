// Controlled Internet Archive discovery and download; no API key, borrowing, or paywalls.
import {createHash} from 'node:crypto';
const MAX=25_000_000, META_MAX=4_000_000;
const hash=(algorithm,bytes)=>createHash(algorithm).update(bytes).digest('hex');
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,149}$/.test(id);
const validFile=name=>typeof name==='string'&&name.length<=240&&/^[-\p{L}\p{M}\p{N}_ .()]+\.(pdf|djvu|epub|fb2|txt)$/iu.test(name);
const restricted=value=>value!==undefined&&value!==null&&value!==false&&value!==0&&value!=='0'&&value!=='false'&&value!=='';
export function recognizedLicense(value){
 if(typeof value!=='string')return null;
 try{
  const u=new URL(value);
  if(!['http:','https:'].includes(u.protocol)||u.hostname!=='creativecommons.org'||u.username||u.password||u.port||u.search||u.hash)return null;
  const path=u.pathname.replace(/\/+$/,'')+'/';
  if(!/^\/(?:publicdomain\/(?:zero|mark)\/1\.0|licenses\/(?:by|by-sa)\/(?:2\.0|2\.5|3\.0|4\.0))\/$/.test(path))return null;
  return 'https://creativecommons.org'+path;
 }catch{return null;}
}
async function readBounded(response,limit){
 if(!response.ok||!response.body)throw Error('HTTP '+response.status);
 const header=response.headers.get('content-length');
 if(header!==null&&Number(header)>limit)throw Error('Response too large');
 const reader=response.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;if((total+=value.byteLength)>limit)throw Error('Response too large');chunks.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 return Buffer.concat(chunks,total);
}
async function json(url,fetcher){
 const r=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{Accept:'application/json'}});
 return JSON.parse((await readBounded(r,META_MAX)).toString('utf8'));
}
function digestFor(file){
 for(const [alg,len] of [['sha256',64],['sha1',40],['md5',32]]){
  const val=file[alg];
  if(typeof val==='string'&&val.length===len&&/^[a-f0-9]+$/i.test(val))return {algorithm:alg,value:val.toLowerCase()};
 }
 return null;
}
function candidate(id,title,file,license){
 const name=file.name,format=name.split('.').pop().toLowerCase(),size=Number(file.size),digest=digestFor(file);
 if(!Number.isSafeInteger(size)||size<1||size>(format==='txt'?2_000_000:MAX))return null;
 const source='https://archive.org/download/'+encodeURIComponent(id)+'/'+encodeURIComponent(name);
 const key=hash('sha256',source);
 const fingerprint=hash('sha256',JSON.stringify({source,format,size,digest,license}));
 return {key,fingerprint,id,name,title:String(title??id).slice(0,1000),format,size,digest,license,source,metadataSource:'https://archive.org/details/'+encodeURIComponent(id),approvalEligible:!!(license&&digest)};
}
export async function inspectArchiveItem(id,{fetcher=fetch,maxFiles=3}={}){
 if(!validId(id)||!Number.isInteger(maxFiles)||maxFiles<1||maxFiles>50)throw Error('Invalid archive item');
 const data=await json('https://archive.org/metadata/'+encodeURIComponent(id),fetcher);
 const m=data.metadata;
 if(!m||m.identifier!==id||!Array.isArray(data.files))throw Error('Invalid archive metadata');
 // Access must remain public; unknown truthy restriction markers fail closed.
 if(restricted(data.is_dark)||restricted(data.private)||restricted(m['access-restricted-item'])||restricted(m['is_dark'])||restricted(m.private)||restricted(m['lending___is_lendable']))return {id,status:'restricted',candidates:[]};
 const license=recognizedLicense(m.licenseurl), candidates=[];
 for(const file of data.files){
  if(!file||restricted(file.private)||restricted(file['access-restricted-item'])||!validFile(file.name))continue;
  const c=candidate(id,m.title,file,license);
  if(c)candidates.push(c);
 }
 candidates.sort((a,b)=>Number(b.approvalEligible)-Number(a.approvalEligible)||['epub','fb2','pdf','txt','djvu'].indexOf(a.format)-['epub','fb2','pdf','txt','djvu'].indexOf(b.format)||a.name.localeCompare(b.name));
 return {id,status:'metadata_only',candidates:candidates.slice(0,maxFiles)};
}
export async function discoverArchiveBooks(query,{fetcher=fetch,maxItems=5,maxFiles=3}={}){
 if(typeof query!=='string'||!query.trim()||query.length>200||!Number.isInteger(maxItems)||maxItems<1||maxItems>10||!Number.isInteger(maxFiles)||maxFiles<1||maxFiles>5)throw Error('Invalid discovery query');
 const url=new URL('https://archive.org/advancedsearch.php');
 url.searchParams.set('q','('+query+') AND mediatype:texts');
 url.searchParams.set('fl[]','identifier');url.searchParams.set('rows',String(maxItems));url.searchParams.set('output','json');
 const data=await json(url.href,fetcher);
 const ids=[...new Set((data.response?.docs??[]).map(d=>d.identifier).filter(validId))].slice(0,maxItems);
 const candidates=[],errors=[];
 for(const id of ids){
  try{candidates.push(...(await inspectArchiveItem(id,{fetcher,maxFiles})).candidates);}
  catch(e){errors.push({id,error:String(e.message??e).slice(0,300)});}
 }
 return {candidates,errors,itemsScanned:ids.length};
}
export function validateCandidate(c){
 if(!c||!validId(c.id)||!validFile(c.name)||c.license!==recognizedLicense(c.license))throw Error('Invalid candidate');
 const rebuilt=candidate(c.id,c.title,{name:c.name,size:c.size,...(c.digest?{[c.digest.algorithm]:c.digest.value}:{})},c.license);
 if(!rebuilt||rebuilt.source!==c.source||rebuilt.key!==c.key||rebuilt.fingerprint!==c.fingerprint||rebuilt.format!==c.format||rebuilt.approvalEligible!==c.approvalEligible)throw Error('Invalid candidate fingerprint');
 return rebuilt;
}
export async function revalidateArchiveCandidate(candidateRecord,{fetcher=fetch}={}){
 const c=validateCandidate(candidateRecord);
 // Re-read metadata before any bytes: do not rely on a stale licence or availability record.
 const data=await inspectArchiveItem(c.id,{fetcher,maxFiles:50});
 if(data.status==='restricted')return {status:'blocked',reason:'restricted_access'};
 const current=data.candidates.find(x=>x.key===c.key);
 if(!current)return {status:'blocked',reason:'file_not_public_or_not_listed'};
 if(current.fingerprint!==c.fingerprint)return {status:'changed',candidate:current};
 return {status:'unchanged',candidate:current};
}
export async function downloadReviewedArchive(candidateRecord,{approvedFingerprint,fetcher=fetch}={}){
 const c=validateCandidate(candidateRecord);
 if(!c.approvalEligible||approvedFingerprint!==c.fingerprint)throw Error('Operator rights review required');
 let target=c.source;
 for(let i=0;i<4;i++){
  const r=await fetcher(target,{redirect:'manual',signal:AbortSignal.timeout(30000),headers:{Accept:'application/octet-stream, application/pdf, application/epub+zip, text/plain, application/xml, text/xml, image/vnd.djvu'}});
  if([301,302,303,307,308].includes(r.status)){
   const next=new URL(r.headers.get('location'),target);
   if(next.protocol!=='https:'||!/(^|\.)archive\.org$/.test(next.hostname)||next.username||next.password||next.port)throw Error('Unsafe redirect');
   target=next.href;continue;
  }
  const type=r.headers.get('content-type')??'';
  if(/^(text\/html|application\/json)(;|$)/i.test(type))throw Error('Unexpected download content');
  if(c.format==='txt'&&!/^(text\/plain|application\/octet-stream)(;|$)/i.test(type))throw Error('Unexpected text content');
  const bytes=await readBounded(r,c.size);
  if(bytes.length!==c.size||hash(c.digest.algorithm,bytes)!==c.digest.value)throw Error('Document digest or size mismatch');
  return bytes;
 }
 throw Error('Too many redirects');
}
