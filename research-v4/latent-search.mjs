// Optional CPU-only statistical semantic retrieval (TF-IDF + LSA).
// Keep the corpus bounded, never send library text to outside services.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {tokenizeTerms} from './document-index.mjs';
const exec=promisify(execFile),worker=fileURLToPath(new URL('./latent-search.py',import.meta.url));
const MAX=500;
export async function latentSearch(corpus,query,{limit=20}={}){
 if(!Array.isArray(corpus)||corpus.length<3||corpus.length>MAX)throw Error('Latent search requires 3–500 passages');
 if(typeof query!=='string'||!query.trim()||query.length>500||!Number.isInteger(limit)||limit<1||limit>100)throw Error('Invalid latent query');
 if(corpus.some(c=>typeof c?.text!=='string'||Array.from(c.text).length>1200||typeof c?.title!=='string'||c.title.length>1000))throw Error('Invalid corpus passage');
 const queryTerms=tokenizeTerms(query);
 if(!queryTerms.length)return [];
 const identifiers=[...new Set(queryTerms.filter(t=>/^\d{3,}$/.test(t)||(/\p{L}/u.test(t)&&/\p{N}/u.test(t))))];
 const passages=corpus.map(c=>tokenizeTerms(c.title+' '+c.text).join(' '));
 const dir=await mkdtemp(join(tmpdir(),'retro-lsa-'));
 try{
  const path=join(dir,'input.json');
  await writeFile(path,JSON.stringify({documents:passages,query:queryTerms.join(' ')}),{mode:0o600});
  let output;
  try{output=(await exec('python3',['-I',worker,path],{timeout:30000,killSignal:'SIGKILL',maxBuffer:256000,encoding:'utf8',env:{...process.env,OMP_NUM_THREADS:'1',OPENBLAS_NUM_THREADS:'1',MKL_NUM_THREADS:'1'}})).stdout;}
  catch(e){throw Error('Local LSA unavailable or failed (requires Python scikit-learn): '+String(e.stderr??e.code??'').slice(0,200));}
  const scores=JSON.parse(output);
  if(!Array.isArray(scores)||scores.some(r=>!Number.isInteger(r.index)||r.index<0||r.index>=corpus.length||!Number.isFinite(r.score)||r.score<.30||r.score>1))throw Error('Invalid LSA output');
  return scores.filter(r=>{
   const words=new Set(passages[r.index].split(' '));
   return identifiers.every(id=>words.has(id));
  }).slice(0,limit).map(r=>({...corpus[r.index],score:r.score,matchMethod:'latent_lsa',status:'unverified_document_text'}));
 }finally{await rm(dir,{recursive:true,force:true});}
}
