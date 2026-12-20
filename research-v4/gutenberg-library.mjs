// Use a local official catalogue snapshot, verify the selected title's machine-readable
// rights record, and read a short excerpt from the designated public mirror.
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {tokenizeTerms} from './document-index.mjs';
const parser=fileURLToPath(new URL('./gutenberg-catalog.py',import.meta.url));
const mirror='https://mirror.csclub.uwaterloo.ca/gutenberg/';
const idPattern=/^[1-9][0-9]{0,6}$/;
function parse(args,signal,bytes){
 return new Promise((resolve,reject)=>{
  const p=spawn('python3',['-I',parser,...args],{signal,stdio:['pipe','pipe','ignore']});
  let output='';
  p.stdout.on('data',b=>{output+=b;if(output.length>8000)p.kill();});
  p.on('error',reject);p.stdin.on('error',reject);
  p.on('close',c=>{if(c!==0||output.length>8000)return reject(Error('Invalid library response'));try{resolve(JSON.parse(output));}catch(e){reject(e);}});
  p.stdin.end(bytes);
 });
}
async function get(url,fetcher,signal,max,types){
 const r=await fetcher(url,{signal,redirect:'error',credentials:'omit',headers:{'user-agent':'RetroPhone-Research-Preview/1.0 (https://github.com/harutmusheghyan-netizen/retrophone-armenia)'}});
 if(!r.ok||!r.body||!types.test(r.headers.get('content-type')??''))throw Error('Source unavailable');
 const rd=r.body.getReader(),parts=[];let n=0;
 try{while(true){const {done,value}=await rd.read();if(done)break;n+=value.byteLength;if(n>max)throw Error('Too large');parts.push(value);}}
 finally{await rd.cancel().catch(()=>{});}
 return Buffer.concat(parts,n);
}
export async function searchGutenberg(query,{catalogPath,fetcher=fetch}={}){
 const empty={results:[],errors:[]};
 if(typeof query!=='string'||query.length>200||!tokenizeTerms(query).length||typeof catalogPath!=='string')throw Error('Invalid library query');
 const signal=AbortSignal.timeout(18000);
 try{
  const c=await parse(['catalog',catalogPath,query],signal);
  if(!c||!idPattern.test(c.id))return empty;
  const id=c.id, rights=await get('https://www.gutenberg.org/cache/epub/'+id+'/pg'+id+'.rdf',fetcher,signal,262144,/^(?:application\/(?:rdf\+xml|xml|octet-stream)|text\/(?:xml|plain))(?:;|$)/iu);
  if(!await parse(['rights',id],signal,rights))return empty;
  const parents=id.length===1?'0':id.slice(0,-1).split('').join('/');
  const file=mirror+parents+'/'+id+'/'+id+'-0.txt';
  const bytes=await get(file,fetcher,signal,1400000,/^(?:text\/plain|application\/octet-stream)(?:;|$)/iu);
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  const start=text.match(/^\*{3} START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*\r?$/im),end=text.match(/^\*{3} END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*\r?$/im);
  if(!start||!end||end.index<=start.index)return empty;
  const body=text.slice(start.index+start[0].length,end.index).replace(/\r/g,'').trim();
  if(body.includes('\u0000')||body.length<50)return empty;
  const paragraphs=body.split(/\n\s*\n/u).map(p=>p.trim().replace(/\s+/gu,' '));
  const passage=paragraphs.find(p=>p.length>=140&&!/^(?:[[(]|contents|chapter |illustration)/iu.test(p));
  if(!passage)return empty;
  const chars=Array.from(passage);
  const excerpt=chars.length>245?chars.slice(0,245).join('').replace(/\s+\S*$/u,'')+'…':passage;
  return {results:[{kind:'library_text',provider:'gutenberg',language:'en',title:c.title,source:'https://www.gutenberg.org/ebooks/'+id,text:excerpt,status:'source_text'}],errors:[]};
 }catch{return {results:[],errors:[{provider:'gutenberg',error:'library_text_unavailable'}]};}
}
