// Local archive prototype for owner exports. Not a cloud persistence adapter.
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,writeFile,readFile,rename,unlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const hash=s=>createHash('sha256').update(s).digest('hex');
function owner(p){if(p?.role!=='owner')throw Error('owner required');}
function validId(id){if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))throw Error('invalid archive id');}
export class LocalArchive {
 #dir;
 constructor(directory){if(typeof directory!=='string'||!directory.trim())throw Error('private directory required');this.#dir=resolve(directory);}
 async save(p,snapshot){
  owner(p);
  const payload=JSON.stringify(snapshot);if(typeof payload!=='string'||Buffer.byteLength(payload)>16*1024*1024)throw Error('invalid snapshot size');
  const id=randomUUID(),digest=hash(payload),createdAt=new Date().toISOString();
  await mkdir(this.#dir,{recursive:true,mode:0o700});
  const tmp=join(this.#dir,id+'.tmp'),dest=join(this.#dir,id+'.json');
  await writeFile(tmp,JSON.stringify({id,createdAt,digest,payload}),{flag:'wx',mode:0o600});
  try{await rename(tmp,dest);}catch(e){await unlink(tmp).catch(()=>{});throw e;}
  return {id,createdAt,digest};
 }
 async load(p,id){
  owner(p);validId(id);
  const raw=JSON.parse(await readFile(join(this.#dir,id+'.json'),'utf8'));
  if(raw.id!==id||typeof raw.payload!=='string'||hash(raw.payload)!==raw.digest)throw Error('archive integrity mismatch');
  return {id,createdAt:raw.createdAt,digest:raw.digest,snapshot:JSON.parse(raw.payload)};
 }
}
