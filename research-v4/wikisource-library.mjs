// Full-text lookup in the openly readable Wikisource collections, not a file download.
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {tokenizeTerms} from './document-index.mjs';
import {mediaWikiRequest,rankWebPassage} from './web-source-search.mjs';
const hosts=Object.freeze({hy:'hy.wikisource.org',ru:'ru.wikisource.org',en:'en.wikisource.org'});
const parser=fileURLToPath(new URL('./library-html.py',import.meta.url));
const validId=v=>Number.isSafeInteger(v)&&v>0;
async function plainText(html,signal){
 return new Promise((resolve,reject)=>{
  const p=spawn('python3',['-I',parser],{signal,stdio:['pipe','pipe','ignore']});
  let n=0, chunks=[];
  p.stdout.on('data',b=>{n+=b.length;if(n>512000)p.kill();else chunks.push(b);});
  p.on('error',reject);p.stdin.on('error',reject);
  p.on('close',code=>code===0&&n<=512000?resolve(Buffer.concat(chunks,n).toString('utf8')):reject(Error('Cannot read source text')));
  p.stdin.end(html);
 });
}
export async function searchWikisource(query,{language='ru',fetcher=fetch}={}){
 if(typeof query!=='string'||query.length>200||!tokenizeTerms(query).length||typeof language!=='string'||!Object.hasOwn(hosts,language))throw Error('Invalid library query');
 const host=hosts[language],signal=AbortSignal.timeout(12000),quoted=query.match(/["«]([^"»]+)["»]/u)?.[1];
 const needle=quoted?tokenizeTerms(quoted).join(' '):'';
 try{
  const data=await mediaWikiRequest(host,{list:'search',srsearch:query.trim(),srnamespace:0,srlimit:2,srprop:''},fetcher,signal);
  for(const hit of (data.query?.search??[]).slice(0,2)){
   if(hit.ns!==0||!validId(hit.pageid)||typeof hit.title!=='string')continue;
   const {parse}=await mediaWikiRequest(host,{action:'parse',pageid:hit.pageid,prop:'text|revid|properties',disableeditsection:1,disabletoc:1},fetcher,signal);
   if(parse?.pageid!==hit.pageid||!validId(parse.revid)||typeof parse.text!=='string')continue;
   const props=parse.properties;
   if(Array.isArray(props)?props.some(p=>p?.name==='disambiguation'):props&&Object.hasOwn(props,'disambiguation'))continue;
   const body=await plainText(parse.text,signal);
   if(needle&&!(' '+tokenizeTerms(body).join(' ')+' ').includes(' '+needle+' '))continue;
   // A title-only hit may not be repeated inside the actual work; show its first real lines.
   const ranked=rankWebPassage(body,quoted??query.trim());
   const excerpt=ranked.trim().length>=20?ranked:Array.from(body.trim()).slice(0,240).join('');
   if(excerpt.trim().length<20)continue;
   return {results:[{kind:'library_text',provider:'wikisource',language,title:hit.title.slice(0,500),source:'https://'+host+'/wiki/Special:PermanentLink/'+parse.revid,text:excerpt,status:'source_text'}],errors:[]};
  }
  return {results:[],errors:[]};
 }catch{return {results:[],errors:[{provider:'wikisource',error:'library_text_unavailable'}]};}
}
