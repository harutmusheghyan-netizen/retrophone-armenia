// Local Beta 1 launcher. Never touches a cloud project, installs dependencies,
// starts background jobs or exposes the HTTP service outside loopback.
import {mkdir,lstat,open,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,join,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {inspectBetaRuntime} from './beta-doctor.mjs';
import {openLibraryStore} from './local-library-store.mjs';
import {openArchiveQueue} from './archive-queue.mjs';
import {createLibraryPanel} from './panel-server.mjs';
import {adaptiveSourceSearch} from './adaptive-source-search.mjs';
import {searchGutenberg} from './gutenberg-library.mjs';
const repoRoot=fileURLToPath(new URL('../',import.meta.url));
const defaultPath=join(homedir(),'retrophone-research-beta1');
function outsideProject(root){
 const rel=relative(repoRoot,root);
 if(rel===''||(!rel.startsWith('..'+(process.platform==='win32'?'\\':'/'))&&rel!=='..'&&!isAbsolute(rel)))throw Error('Data directory must be outside the source repository');
}
async function privateDir(path,create=false){
 if(create)await mkdir(path,{recursive:true,mode:0o700});
 const info=await lstat(path);
 if(!info.isDirectory()||info.isSymbolicLink()||(info.mode&0o077)!==0)throw Error('Use a private regular directory (0700)');
 const root=await realpath(path);outsideProject(root);return root;
}
async function readToken(path){
 const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const st=await f.stat();
  if(!st.isFile()||(st.mode&0o077)!==0||st.size!==65)throw Error('Unsafe token file');
  const b=Buffer.alloc(66);let n=0;
  while(n<b.length){const {bytesRead}=await f.read(b,n,b.length-n,null);if(!bytesRead)break;n+=bytesRead;}
  const token=b.subarray(0,n).toString('utf8');
  if(!/^[a-f0-9]{64}\n$/.test(token))throw Error('Invalid token file');
  return token.trim();
 }finally{await f.close();}
}
async function ensureToken(root){
 const p=join(root,'operator.token');
 try{const f=await open(p,'wx',0o600);try{await f.writeFile(randomBytes(32).toString('hex')+'\n');}finally{await f.close();}}
 catch(e){if(e.code!=='EEXIST')throw e;}
 return readToken(p);
}
function stores(root){
 const library=openLibraryStore(join(root,'library.sqlite'));
 try{return {library,queue:openArchiveQueue(join(root,'acquisition.sqlite'))};}
 catch(e){library.close();throw e;}
}
export async function initializeBeta(path=defaultPath){
 const requested=resolve(path);outsideProject(requested);
 const root=await privateDir(requested,true);
 await privateDir(join(root,'inbox'),true);
 await ensureToken(root);
 const {library,queue}=stores(root);
 try{return {release:'4.0-beta.1',directory:root,library:library.stats(),queue:queue.stats(),tokenFile:join(root,'operator.token'),localOnly:true};}
 finally{library.close();queue.close();}
}
export async function startBeta(path=defaultPath,{port=8765}={}){
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid port');
 const root=await privateDir(resolve(path)),token=await readToken(join(root,'operator.token'));
 const capabilities=await inspectBetaRuntime();
 if(!capabilities.sqlite)throw Error('Node SQLite unavailable');
 const {library,queue}=stores(root);
 try{
  const catalogPath=join(root,'gutenberg-catalog.csv');
  const file=await lstat(catalogPath).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
  const gutenberg=file?.isFile()?query=>searchGutenberg(query,{catalogPath}):undefined;
  const adaptiveSearch=(query,options)=>adaptiveSourceSearch(query,{...options,gutenberg});
  const server=createLibraryPanel({library,queue,token,port,capabilities,adaptiveSearch});
  server.listen(port,'127.0.0.1');await once(server,'listening');
  let closed=false;
  return {server,capabilities,url:'http://127.0.0.1:'+port,close:async()=>{if(closed)return;closed=true;await new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));library.close();queue.close();}};
 }catch(e){library.close();queue.close();throw e;}
}
async function main(){
 const [cmd,...args]=process.argv.slice(2);
 if(cmd==='doctor'&&!args.length){console.log(JSON.stringify(await inspectBetaRuntime(),null,2));return;}
 if(cmd==='init'&&args.length<=1){console.log(JSON.stringify(await initializeBeta(args[0]),null,2));return;}
 if(cmd==='start'&&args.length<=2){
  const r=await startBeta(args[0],{port:args[1]===undefined?8765:Number(args[1])});
  console.log(JSON.stringify({release:r.capabilities.release,url:r.url,username:'operator',authentication:'private operator.token file',localOnly:true}));
  const stop=async()=>{try{await r.close();}catch{process.exitCode=1;}};
  process.once('SIGINT',stop);process.once('SIGTERM',stop);return;
 }
 throw Error('Usage: node research-v4/beta.mjs doctor | init [PRIVATE_DIR] | start [PRIVATE_DIR] [PORT]');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{await main();}catch(e){console.error(e.message);process.exitCode=1;}
}
