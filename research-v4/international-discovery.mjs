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
async function parseSru(bytes,mode="gallica"){
 return new Promise((resolve,reject)=>{
  const child=spawn('python3',['-I',SRU,mode],{stdio:['pipe','pipe','ignore']});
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
const archiveId=id=>typeof id==='string'&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,149}$/.test(id);
let lastOpenLibrary=0;
function params(base,values){const u=new URL(base);for(const [k,v] of Object.entries(values))u.searchParams.set(k,String(v));return u;}
function museumTitle(x){
 const a=x?.attributes??{};
 const value=a.title??a.name??a.summary;
 const titles=Array.isArray(value)?value:[value];
 return titles.map(t=>typeof t==='string'?t:t?.value).find(t=>typeof t==='string'&&t.trim());
}
function koreaLink(value){
 try{
  const u=new URL(value,'https://www.nl.go.kr');
  if(!/^\/NL\/(?:contents|search)\//.test(u.pathname)||[...u.searchParams.keys()].some(k=>/key|token|auth|secret/i.test(k)))return null;
  return safeUrl(u.href,['www.nl.go.kr','nl.go.kr']);
 }catch{return null;}
}
const sources={
 loc:{name:'Library of Congress',country:'US',url:(q,n)=>params('https://www.loc.gov/search/',{q,fo:'json',c:n,at:'results'}),parse:d=>(d.results??[]).map(x=>({title:x.title,url:safeUrl(x.url,['www.loc.gov','loc.gov']),rights:x['rights-advisory']}))},
 crossref:{name:'Crossref',country:'International',url:(q,n)=>params('https://api.crossref.org/works',{'query.bibliographic':q,rows:n}),parse:d=>(d.message?.items??[]).map(x=>({title:x.title?.[0],url:typeof x.DOI==='string'?safeUrl('https://doi.org/'+x.DOI,['doi.org']):null,rights:(x.license??[]).map(l=>l.URL)}))},
 gallica:{name:'Gallica / Bibliothèque nationale de France',country:'FR',xml:true,url:(q,n)=>params('https://openapi.bnf.fr/recherche/sru/gallica/1.0.0/sru',{version:'1.2',operation:'searchRetrieve',query:'dc.title all "'+q.replace(/["\\]/g,' ')+'"',maximumRecords:n}),parse:d=>d.map(x=>({...x,url:safeUrl(x.url,['gallica.bnf.fr'])}))},
 dnb:{name:'German National Library',country:'DE',xml:true,url:(q,n)=>params('https://services.dnb.de/sru/dnb',{version:'1.1',operation:'searchRetrieve',query:'tit all "'+q.replace(/["\\]/g,' ')+'"',maximumRecords:n,recordSchema:'MARC21-xml'}),parse:d=>d.map(x=>({...x,url:safeUrl(x.url,['d-nb.info'])}))},
 ndl:{name:'National Diet Library',country:'JP',xml:true,url:(q,n)=>params('https://ndlsearch.ndl.go.jp/api/opensearch',{title:q,cnt:n,dpid:'iss-ndl-opac'}),parse:d=>d.map(x=>({...x,url:safeUrl(x.url,['ndlsearch.ndl.go.jp','dl.ndl.go.jp'])}))},
 openlibrary:{name:'Open Library',country:'International',url:(q,n)=>params('https://openlibrary.org/search.json',{q,limit:n,fields:'key,title,ia,ebook_access'}),parse:d=>(d.docs??[]).map(x=>({title:x.title,url:typeof x.key==='string'&&/^\/works\/OL[0-9]+W$/.test(x.key)?'https://openlibrary.org'+x.key:null,archiveIds:x.ebook_access==='public'&&Array.isArray(x.ia)?x.ia.filter(archiveId).slice(0,3):[]}))},
 smg:{name:'Science Museum Group',country:'GB',url:(q,n)=>params('https://collection.sciencemuseumgroup.org.uk/search',{q,'page[size]':n}),parse:d=>(d.data??[]).filter(x=>['objects','documents'].includes(x.type)).map(x=>({title:museumTitle(x),url:safeUrl(x.links?.self,['collection.sciencemuseumgroup.org.uk']),rights:[]}))},
 nlk:{name:'National Library of Korea',country:'KR',key:'nlkKey',xml:true,url:(q,n,key)=>params('https://www.nl.go.kr/NL/search/openApi/search.do',{key,apiType:'xml',srchTarget:'title',kwd:q,pageNum:1,pageSize:n}),parse:d=>d.map(x=>({...x,url:koreaLink(x.url)}))},
 europeana:{name:'Europeana',country:'EU',key:'europeanaKey',url:(q,n,key)=>params('https://api.europeana.eu/record/v2/search.json',{query:q,rows:n,wskey:key}),parse:d=>(d.items??[]).map(x=>({title:x.title?.[0],url:safeUrl(x.guid,['www.europeana.eu','europeana.eu']),rights:x.rights}))}
};
export const internationalSourceCatalog=Object.entries(sources).map(([id,s])=>({id,name:s.name,country:s.country,keyRequired:!!s.key,mode:'metadata_only'}));
export async function discoverInternational(query,{providers=['loc','crossref','gallica','dnb','ndl','openlibrary','smg'],limit=10,fetcher=fetch,europeanaKey,nlkKey,xmlParser=parseSru}={}){
 if(typeof query!=='string'||!query.trim()||query.length>200||!Number.isInteger(limit)||limit<1||limit>20||!Array.isArray(providers)||providers.length>Object.keys(sources).length||providers.some(p=>!Object.hasOwn(sources,p)))throw Error('Invalid international search');
 const candidates=[],errors=[],skipped=[];
 // One bounded request per distinct provider, in parallel; no background polling.
 const batches=await Promise.all([...new Set(providers)].map(async id=>{
  const candidates=[],errors=[],skipped=[];
  const s=sources[id],key=s.key==='europeanaKey'?europeanaKey:s.key==='nlkKey'?nlkKey:undefined;
  if(s.key&&!key){skipped.push({provider:id,reason:'explicit_api_key_required'});return {candidates,errors,skipped};}
  try{
   if(id==='openlibrary'&&fetcher===fetch){const now=Date.now();if(now-lastOpenLibrary<1000)return {candidates,errors:[{provider:id,error:'metadata_unavailable'}],skipped};lastOpenLibrary=now;}
   const r=await fetcher(s.url(query,limit,key),{redirect:'error',signal:AbortSignal.timeout(15000),headers:{Accept:s.xml?'application/xml':'application/json'}});
   const bytes=await read(r),data=s.xml?await xmlParser(bytes,id):JSON.parse(bytes.toString('utf8'));
   const unique=new Set();
   for(const item of s.parse(data).slice(0,limit)){
    if((key&&JSON.stringify(item).includes(key))||!item.url||typeof item.title!=='string'||!item.title.trim()||unique.has(item.url))continue;
    unique.add(item.url);
    const rights=Array.isArray(item.rights)?item.rights:[item.rights];
    candidates.push({provider:id,sourceName:s.name,country:s.country,title:item.title.slice(0,1000),url:item.url,rightsMetadata:rights.filter(x=>typeof x==='string').slice(0,5).map(x=>x.slice(0,500)),status:'metadata_only',downloadApproved:false,...(item.archiveIds?.length?{archiveIds:[...new Set(item.archiveIds)]}:{})});
   }
  }catch(e){errors.push({provider:id,error:'metadata_unavailable'});} // never leak URL keys
  return {candidates,errors,skipped};
 }));
 for(const b of batches){candidates.push(...b.candidates);errors.push(...b.errors);skipped.push(...b.skipped);}
 return {candidates,errors,skipped};
}
