import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {LocalArchive} from './local-archive.mjs';
test('owner snapshot survives archive instance restart and rejects tampering',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'rp-agent-'));
 try{
  const owner={role:'owner'},a=new LocalArchive(dir);
  const snapshot={messages:[{original:'TEST'}],knowledge:[]};
  const saved=await a.save(owner,snapshot);
  const fresh=new LocalArchive(dir);
  assert.deepEqual((await fresh.load(owner,saved.id)).snapshot,snapshot);
  await assert.rejects(fresh.load({role:'research'},saved.id));
  await assert.rejects(fresh.load(owner,'../bad'));
  const file=join(dir,saved.id+'.json'),raw=JSON.parse(await readFile(file,'utf8'));
  raw.payload='{}';await writeFile(file,JSON.stringify(raw));
  await assert.rejects(fresh.load(owner,saved.id),/integrity/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
