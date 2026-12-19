// Metadata discovery only. No remote documents are downloaded and no rights are inferred.
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const SRU=fileURLToPath(new URL('./sru-metadata.py',import.meta.url)),MAX=2_000_000;
function safeUrl(value,hosts){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&hosts.includes(u.hostname)?u.href:null;}catch{return null;}
}
async function read(response){
 if(!response.ok||!response.body)throw Error('HTTP '+response.status);
 const reader=response.body.getReader();let total=0;const data=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;if((total+=value.byteLength)>MAX)throw Error('Metadata response too large');data.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 return Buffer.concat(data,total);
}
async function parseSru(bytes){
 return new Promise((resolve,reject)=>{
  const child=spawn('python3',['-I',SRU],{stdio:['pipe','pipe','ignore']});
  let output='',settled=false;
  function finish(error,value){if(settled)return;settled=true;clearTimeout(timer);error?reject(error):resolve(value);}
  const timer=setTimeout(()=>{child.kill('SIGKILL');finish(Error('SRU parser timeout'));},10000);
  child.on('error',()=>finish(Error('SRU parser unavailable')));
  child.stdout.on('data',chunk=>{output+=chunk;if(output.length>MAX){child.kill('SIGKILL');finish(Error('SRU output too large'));}});
  child.stdin.on('error',()=>{});
  child.on('close',code=>{if(code!==0)return finish(Error('Invalid SRU response'));try{finish(null,JSON.parse(output));}catch(e){finish(e);}});
  child.stdin.end(bytes);
 });
}
function params(base,values){const u=new URL(base);for(const [k,v] of Object.entries(values))u.searchParams.set(k,String(v));return u;}
const sources={
 loc:{name:'Library of Congress',country:'US',url:(q,n)=>params('https://www.loc.gov/search/',{q,fo:'json',c:n,at:'results'}),parse:d=>(d.results??[]).map(x=>({title:x.title,url:safeUrl(x.url,['www.loc.gov','loc.gov']),rights:x['rights-advisory']}))},
 crossref:{name:'Crossref',country:'International',url:(q,n)=>params('https://api.crossref.org/works',{'query.bibliographic':q,rows:n}),parse:d=>(d.message?.items??[]).map(x=>({title:x.title?.[0],url:typeof x.DOI==='string'?safeUrl('https://doi.org/'+x.DOI,['doi.org']):null,rights:(x.license??[]).map(l=>l.URL)}))},
 gallica:{name:'Gallica / Bibliothèque nationale de France',country:'FR',xml:true,url:(q,n)=>params('https://openapi.bnf.fr/recherche/sru/gallica/1.0.0/sru',{version:'1.2',operation:'searchRetrieve',query:'dc.title all "'+q.replace(/["\\]/g,' ')+'"',maximumRecords:n}),parse:d=>d.map(x=>({...x,url:safeUrl(x.url,['gallica.bnf.fr'])}))},
 europeana:{name:'Europeana',country:'EU',key:'europeanaKey',url:(q,n,key)=>params('https://api.europeana.eu/record/v2/search.json',{query:q,rows:n,wskey:key}),parse:d=>(d.items??[]).map(x=>({title:x.title?.[0],url:safeUrl(x.guid,['www.europeana.eu','europeana.eu']),rights:x.rights}))}
};
export const internationalSourceCatalog=Object.entries(sources).map(([id,s])=>({id,name:s.name,country:s.country,keyRequired:!!s.key,mode:'metadata_only'}));
export async function discoverInternational(query,{providers=['loc','crossref','gallica'],limit=10,fetcher=fetch,europeanaKey,xmlParser=parseSru}={}){
 if(typeof query!=='string'||!query.trim()||query.length>200||!Number.isInteger(limit)||limit<1||limit>20||!Array.isArray(providers)||providers.length>4||providers.some(p=>!Object.hasOwn(sources,p)))throw Error('Invalid international search');
 const candidates=[],errors=[],skipped=[];
 for(const id of new Set(providers)){
  const s=sources[id],key=s.key==='europeanaKey'?europeanaKey:undefined;
  if(s.key&&!key){skipped.push({provider:id,reason:'explicit_api_key_required'});continue;}
  try{
   const r=await fetcher(s.url(query,limit,key),{redirect:'error',signal:AbortSignal.timeout(15000),headers:{Accept:s.xml?'application/xml':'application/json'}});
   const bytes=await read(r),data=s.xml?await xmlParser(bytes):JSON.parse(bytes.toString('utf8'));
   const unique=new Set();
   for(const item of s.parse(data).slice(0,limit)){
    if(!item.url||typeof item.title!=='string'||!item.title.trim()||unique.has(item.url))continue;
    unique.add(item.url);
    const rights=Array.isArray(item.rights)?item.rights:[item.rights];
    candidates.push({provider:id,sourceName:s.name,country:s.country,title:item.title.slice(0,1000),url:item.url,rightsMetadata:rights.filter(x=>typeof x==='string').slice(0,5).map(x=>x.slice(0,500)),status:'metadata_only',downloadApproved:false});
   }
  }catch(e){errors.push({provider:id,error:'metadata_unavailable'});} // never leak URL keys
 }
 return {candidates,errors,skipped};
}
