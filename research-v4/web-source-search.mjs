// Operator-initiated Wikimedia lookup. Plain text only, no archive import or publication.
import {tokenizeTerms} from './document-index.mjs';
const hosts=Object.freeze({en:'en.wikipedia.org',ru:'ru.wikipedia.org',hy:'hy.wikipedia.org'});
const maxBytes=512_000,positiveId=v=>Number.isSafeInteger(v)&&v>0;
const ua='RetroPhone-Research-Preview/1.0 (https://github.com/harutmusheghyan-netizen/retrophone-armenia)';
export async function mediaWikiRequest(host,params,fetcher,signal){
 const u=new URL('/w/api.php','https://'+host);
 for(const [key,value] of Object.entries({action:'query',format:'json',formatversion:2,...params}))u.searchParams.set(key,String(value));
 const r=await fetcher(u,{redirect:'error',signal,credentials:'omit',headers:{accept:'application/json','user-agent':ua}});
 if(!r.ok||!r.body)throw Error('Source unavailable');
 const rd=r.body.getReader(),chunks=[];let bytes=0;
 try{while(true){
  const {done,value}=await rd.read();if(done)break;
  bytes+=value.byteLength;if(bytes>maxBytes)throw Error('Source response too large');chunks.push(value);
 }}finally{await rd.cancel().catch(()=>{});}
 const result=JSON.parse(Buffer.concat(chunks,bytes).toString('utf8'));
 if(result.error)throw Error('Source unavailable');return result;
}
export function rankWebPassage(text,query){
 const ordered=tokenizeTerms(query),q=new Set(ordered);
 const pairs=ordered.slice(1).map((t,i)=>ordered[i]+' '+t);
 if(!q.size)return '';
 let best='',top=0;
 for(const line of text.split(/\r?\n/)){
  if(!line.trim()||/^\s*=/.test(line))continue;
  const chars=Array.from(line.trim());
  for(let offset=0;offset<chars.length;offset+=135){
   let value=chars.slice(offset,offset+245).join('');
   if(offset+245<chars.length)value=value.replace(/\s+\S*$/u,'')+'…';
   if(offset>0)value='…'+value.replace(/^\S*\s+/u,'');
   const sequence=tokenizeTerms(value),terms=new Set(sequence);
   const adjacent=new Set(sequence.slice(1).map((t,i)=>sequence[i]+' '+t));
   const count=[...q].filter(t=>terms.has(t)).length;
   if(!count)continue;
   const pairing=pairs.filter(pair=>adjacent.has(pair)).length;
   const score=count+pairing*0.75+(value.toLowerCase().includes(query.toLowerCase())?1.5:0)+value.length/2000;
   if(score>top){top=score;best=value;}
   if(offset+245>=chars.length)break;
  }
 }
 return best;
}
export async function searchOpenWeb(query,{language='ru',fetcher=fetch}={}){
 if(typeof query!=='string'||!query.trim()||query.length>200||typeof language!=='string'||!Object.hasOwn(hosts,language)||!tokenizeTerms(query).length)throw Error('Invalid web search');
 const host=hosts[language],signal=AbortSignal.timeout(10000);
 const unavailable={results:[],errors:[{provider:'wikipedia',error:'web_text_unavailable'}]};
 try{
  const data=await mediaWikiRequest(host,{list:'search',srsearch:query.trim(),srnamespace:0,srlimit:1,srprop:''},fetcher,signal);
  const id=data.query?.search?.[0]?.pageid;
  if(!id)return {results:[],errors:[]};
  if(!positiveId(id))throw Error('Invalid source record');
  const page=(await mediaWikiRequest(host,{prop:'extracts|revisions',pageids:id,explaintext:1,rvprop:'ids'},fetcher,signal)).query?.pages?.[0];
  const rev=page?.revisions?.[0]?.revid;
  if(page?.pageid!==id||!positiveId(rev)||typeof page.title!=='string'||typeof page.extract!=='string')throw Error('Invalid source record');
  const text=rankWebPassage(page.extract,query.trim());
  const source='https://'+host+'/wiki/Special:PermanentLink/'+rev;
  return {results:text?[{kind:'web_text',provider:'wikipedia',language,title:page.title.slice(0,500),source,text,status:'unverified_web_text'}]:[],errors:[]};
 }catch{return unavailable;}
}
