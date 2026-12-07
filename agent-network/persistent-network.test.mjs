import test from 'node:test';
import assert from 'node:assert/strict';
import {makePersistentNetwork} from './persistent-network.mjs';
const id='12345678-1234-4234-8234-123456789abc';
function fixture({failAudit=false}={}){
 const calls=[];let released=0;
 const task={id,title:'Example',members:['manager','research','quality'],status:'open'};
 const c={async query(sql,args=[]){calls.push([sql,args]);if(sql.startsWith('INSERT INTO retro_agent_private.audit')&&failAudit)throw Error('audit failure');
 if(sql.startsWith('SELECT id,title'))return {rows:task.members.includes(args[1])?[task]:[]};
 if(sql.startsWith('INSERT INTO retro_agent_private.tasks'))return {rows:[{id:args[0]}]};
 if(sql.startsWith('INSERT INTO retro_agent_private.messages'))return {rows:[{id:args[0],sender:args[2],original:args[4]}]};
 return {rows:[]};},release(){released++;}};
 const api=makePersistentNetwork({pool:{async connect(){return c;}},authenticate:h=>({'manager-token':'manager','catalog-token':'catalog','image-token':'images','quality-token':'quality_security'})[h]??null});
 return {api,calls,released:()=>released};
}
test('trusted identity maps deployed catalog role and ignores supplied sender',async()=>{
 const f=fixture();const m=await f.api.post('catalog-token',{taskId:id,type:'finding',original:"test ' SQL",language:'ru',sender:'manager'});
 assert.equal(m.sender,'research');assert.equal(m.original,"test ' SQL");
 assert.equal(f.calls.at(-1)[0],'COMMIT');assert.equal(f.released(),1);
 assert.ok(f.calls.some(([s,a])=>s.includes('audit')&&a[1]==='research'));
 assert.ok(f.calls.every(([s])=>!s.includes("test ' SQL")));
});
test('authorization blocks wrong roles and nonmembers',async()=>{
 const f=fixture();
 await assert.rejects(f.api.createTask('catalog-token',{title:'Example',members:[]}),/manager/);
 await assert.rejects(f.api.post('catalog-token',{taskId:id,type:'decision',original:'x',language:'ru'}),/denied/);
 await assert.rejects(f.api.readTask('image-token',id),/denied/);
 await assert.rejects(f.api.readTask('bad-token',id),/denied/);
 assert.equal(f.calls.at(-1)[0],'ROLLBACK');
});
test('failed audit rolls back and releases connection',async()=>{
 const f=fixture({failAudit:true});
 await assert.rejects(f.api.createTask('manager-token',{title:'Example',members:['research']}),/audit failure/);
 assert.equal(f.calls.at(-1)[0],'ROLLBACK');assert.equal(f.released(),1);
});
