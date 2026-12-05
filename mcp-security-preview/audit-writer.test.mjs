import test from 'node:test';
import assert from 'node:assert/strict';
import {createAuditWriter} from './audit-writer.mjs';
const event={eventId:'fixture-1',at:'2026-12-05T23:00:00Z',version:'0.6.0',role:'manager',tool:'project_policy',ok:true,elapsedMs:12};
test('only permitted fields reach storage',async()=>{
 let row;
 const write=createAuditWriter({insert:async r=>{row=r}});
 assert.deepEqual(await write({...event,token:'fixture-secret'}),{ok:true});
 assert.deepEqual(row,{event_id:'fixture-1',at:'2026-12-05T23:00:00.000Z',version:'0.6.0',role:'manager',tool:'project_policy',ok:true,elapsed_ms:12});
});
test('retry preserves event identity',async()=>{
 const rows=[],delays=[];
 const write=createAuditWriter({insert:async r=>{rows.push(r);if(rows.length<3)throw Error('temporary')},sleep:async ms=>{delays.push(ms)}});
 assert.deepEqual(await write(event),{ok:true});
 assert.equal(rows.length,3);assert.equal(rows[0],rows[2]);assert.deepEqual(delays,[100,200]);
});
test('persistent failure emits sanitized notification',async()=>{
 let attempts=0;const alerts=[];
 const write=createAuditWriter({insert:async()=>{attempts++;throw Error('private fixture')},sleep:async()=>{},onFailure:async e=>{alerts.push(e)}});
 assert.deepEqual(await write(event),{ok:false});assert.equal(attempts,3);
 assert.deepEqual(alerts,[{event:'mcp_audit_write_failed',eventId:'fixture-1'}]);
});
for(const [field,value] of [['role','unknown'],['elapsedMs',-1],['elapsedMs',Infinity],['ok','true'],['at','invalid'],['tool','bad tool'],['eventId',''],['version','invalid']]){
 test('reject invalid '+field+' '+String(value),async()=>{
  let calls=0;const write=createAuditWriter({insert:async()=>{calls++}});
  await assert.rejects(write({...event,[field]:value}),TypeError);assert.equal(calls,0);
 });
}
test('legacy null role retained',async()=>{
 let row;const write=createAuditWriter({insert:async r=>{row=r}});
 await write({...event,role:null});assert.equal(row.role,null);
});
