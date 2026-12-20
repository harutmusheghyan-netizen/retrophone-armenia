import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {timingSafeEqual} from 'node:crypto';
import {openLibraryStore} from './local-library-store.mjs';
import {openArchiveQueue} from './archive-queue.mjs';
import {semanticSearch} from './semantic-search.mjs';
import {discoverInternational,internationalSourceCatalog} from './international-discovery.mjs';
import {manualSourceDirectory} from './source-directory.mjs';
import {discoverIntoQueue,inspectIntoQueue,runAcquisitionBatch} from './acquisition-worker.mjs';
import {researchSpecificationReport} from './evidence-report.mjs';
import {searchOpenWeb} from './web-source-search.mjs';
import {adaptiveSourceSearch} from './adaptive-source-search.mjs';
const assets={'/':['index.html','text/html; charset=utf-8'],'/panel.css':['panel.css','text/css; charset=utf-8'],'/panel.js':['panel.js','text/javascript; charset=utf-8'],'/i18n.mjs':['i18n.mjs','text/javascript; charset=utf-8']};
const security={'cache-control':'no-store','x-content-type-options':'nosniff','x-frame-options':'DENY','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",'referrer-policy':'no-referrer'};
function json(res,status,body){res.writeHead(status,{...security,'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));}
async function body(req){
 const chunks=[];let size=0;
 for await(const chunk of req){size+=chunk.length;if(size>16000)throw Error('Request too large');chunks.push(chunk);}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export function createLibraryPanel({library,queue,token,port=8765,capabilities=null,discover=discoverInternational,archiveDiscover=discoverIntoQueue,archiveInspect=inspectIntoQueue,runBatch=runAcquisitionBatch,webSearch=searchOpenWeb,adaptiveSearch=adaptiveSourceSearch}={}){
 if(!library||!queue||typeof token!=='string'||token.length<24||!Number.isInteger(port)||port<1024||port>65535)throw Error('Private panel requires a strong operator token and local stores');
 const host='127.0.0.1:'+port,origin='http://'+host,expected=Buffer.from('Basic '+Buffer.from('operator:'+token).toString('base64'));
 let busy=false, webBusy=false;
 function auth(req){const value=Buffer.from(req.headers.authorization??'');return value.length===expected.length&&timingSafeEqual(value,expected);}
 return createServer(async(req,res)=>{
  if(req.headers.host!==host){json(res,403,{error:'Invalid host',code:'INVALID_HOST'});return;}
  if(!auth(req)){res.writeHead(401,{...security,'www-authenticate':'Basic realm="RetroPhone Research Preview"'});res.end('Authentication required');return;}
  try{
   const path=new URL(req.url,origin).pathname;
   if(req.method==='GET'&&assets[path]){
    const [name,type]=assets[path];res.writeHead(200,{...security,'content-type':type});res.end(await readFile(new URL('./panel/'+name,import.meta.url)));return;
   }
   if(req.method==='GET'&&path==='/api/status'){
    const jobs=queue.list().map(j=>({key:j.key,candidate:j.candidate,state:j.state,attempts:j.attempts,error:j.error,result:j.result}));
    return json(res,200,{library:await library.stats(),queue:queue.stats(),jobs,sources:internationalSourceCatalog,manualSources:manualSourceDirectory,capabilities,busy});
   }
   if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-library-ui']!=='1'||!/^application\/json(?:;|$)/.test(req.headers['content-type']??''))return json(res,403,{error:'Invalid request',code:'INVALID_REQUEST'});
   const args=await body(req);
   if(path==='/api/search')return json(res,200,{results:await semanticSearch((q,n)=>library.search(q,n),args.query,{limit:20})});
   if(path==='/api/web-search'||path==='/api/adaptive-search'){
    if(webBusy)return json(res,409,{error:'Operation in progress',code:'BUSY'});
    webBusy=true;try{const lookup=path==='/api/adaptive-search'?adaptiveSearch:webSearch;return json(res,200,await lookup(args.query,{language:args.language}));}finally{webBusy=false;}
   }
   if(path==='/api/evidence')return json(res,200,await researchSpecificationReport(library,args.model));
   if(busy)return json(res,409,{error:'Operation in progress',code:'BUSY'});
   busy=true;
   try{
    if(path==='/api/discover')return json(res,200,await discover(args.query));
    if(path==='/api/archive-discover')return json(res,200,await archiveDiscover(queue,args.query));
    if(path==='/api/archive-inspect')return json(res,200,await archiveInspect(queue,args.id));
    if(path==='/api/approve'){
     const job=queue.approve(args.key,args.fingerprint,args.note);
     return json(res,200,{key:job.key,state:job.state});
    }
    if(path==='/api/run')return json(res,200,await runBatch(queue,library,{maxJobs:2}));
    return json(res,404,{error:'Unknown endpoint',code:'NOT_FOUND'});
   }finally{busy=false;}
  }catch(e){return json(res,400,{error:'Operation failed; verify input and local setup.',code:'OPERATION_FAILED'});}
 });
}
if(import.meta.url===new URL(process.argv[1]??'', 'file://'+process.cwd()+'/').href){
 const [db,queuePath]=process.argv.slice(2),token=process.env.RESEARCH_PANEL_TOKEN,port=Number(process.env.RESEARCH_PANEL_PORT??8765);
 if(!db||!queuePath||!token||token.length<24)throw Error('Set RESEARCH_PANEL_TOKEN (at least 24 chars) and supply private library and queue DB paths.');
 const library=openLibraryStore(db),queue=openArchiveQueue(queuePath);
 const server=createLibraryPanel({library,queue,token,port});
 server.listen(port,'127.0.0.1',()=>console.log('Local Preview: http://127.0.0.1:'+port+' (operator authentication required)'));
 const stop=()=>server.close(()=>{library.close();queue.close();});
 process.on('SIGINT',stop);process.on('SIGTERM',stop);
}
