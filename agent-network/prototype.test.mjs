import test from 'node:test';
import assert from 'node:assert/strict';
import {AgentNetwork,decodeTerms} from './prototype.mjs';
const p=role=>({role});
test('collaboration, provenance and owner export',()=>{
 const n=new AgentNetwork();
 const t=n.createTask(p('manager'),{title:'Synthetic example',members:['research','translation']});
 const m=n.post(p('research'),{taskId:t.id,type:'finding',original:'REQ ACK UNKNOWN',protocol:'rp-terms-v1'});
 assert.equal(m.translation.status,'partial'); assert.deepEqual(m.translation.unknown,['UNKNOWN']);
 n.translate(p('translation'),{messageId:m.id,language:'ru',translation:'Запрос подтверждён',unresolved:['UNKNOWN']});
 const k=n.proposeKnowledge(p('research'),{taskId:t.id,claim:'Synthetic claim',sources:['https://example.org/'],messageIds:[m.id]});
 assert.throws(()=>n.acceptKnowledge(p('manager'),k.id));
 n.reviewKnowledge(p('quality'),{id:k.id,approved:true,rationale:'Synthetic verification'});
 assert.equal(n.acceptKnowledge(p('manager'),k.id).status,'accepted');
 assert.equal(n.exportOwner(p('owner')).messages.length,1);
 assert.throws(()=>n.exportOwner(p('research')));
});
test('role checks, isolation, suspension',()=>{
 const n=new AgentNetwork(); const t=n.createTask(p('manager'),{title:'Synthetic example',members:['research']});
 assert.throws(()=>n.readTask(p('image'),t.id));
 assert.throws(()=>n.post(p('research'),{taskId:t.id,type:'decision',original:'test',language:'ru'}));
 n.pause(p('owner'),'research'); assert.throws(()=>n.readTask(p('research'),t.id));
 n.pause(p('owner'),'research',false); assert.equal(n.readTask(p('research'),t.id).task.id,t.id);
 assert.throws(()=>n.createTask(p('research'),{title:'test',members:[]}));
});
test('unknown terms are not silently translated',()=>{assert.equal(decodeTerms('REQ READY').status,'decoded');assert.equal(decodeTerms('NEW').status,'partial');});
