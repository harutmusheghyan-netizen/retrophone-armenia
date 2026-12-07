// Agent Network 0.3: persistent collaboration adapter, NOT deployed.
// pool is an injected PostgreSQL pool. authenticate is the deployed MCP's
// trusted Bearer verifier. Never accept identity from client JSON.
import {randomUUID} from 'node:crypto';
const roles=Object.freeze({manager:'manager',catalog:'research',translation:'translation',news:'news',images:'image',quality_security:'quality'});
const domain=new Set(Object.values(roles));
const types=new Set(['request','finding','proposal','review','decision','status']);
const languages=new Set(['ru','hy','en','rp-terms-v1']);
function clean(v,n){if(typeof v!=='string'||!v.trim()||v.length>n)throw Error('invalid text');return v.trim();}
function uuid(v){if(typeof v!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))throw Error('invalid id');return v;}
export function makePersistentNetwork({pool,authenticate}){
 if(typeof pool?.connect!=='function'||typeof authenticate!=='function')throw Error('configuration required');
 function principal(header){const v=authenticate(header);if(!Object.hasOwn(roles,v))throw Error('access denied');return roles[v];}
 async function tx(fn){const c=await pool.connect();try{await c.query('BEGIN');const v=await fn(c);await c.query('COMMIT');return v;}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}}
 async function audit(c,actor,action,target){await c.query('INSERT INTO retro_agent_private.audit(id,actor,action,target) VALUES($1,$2,$3,$4)',[randomUUID(),actor,action,target]);}
 async function task(c,id,actor,lock=false){const r=await c.query('SELECT id,title,members,status,created_at FROM retro_agent_private.tasks WHERE id=$1 AND $2=ANY(members)'+(lock?' FOR UPDATE':''),[uuid(id),actor]);if(r.rows.length!==1)throw Error('task access denied');return r.rows[0];}
 return Object.freeze({
  async createTask(header,{title,members}){
   const actor=principal(header);if(actor!=='manager')throw Error('manager required');
   if(!Array.isArray(members)||members.length>6||members.some(x=>!domain.has(x)))throw Error('invalid members');
   const data=[randomUUID(),clean(title,300),[...new Set(['manager','quality',...members])],'open'];
   return tx(async c=>{const r=await c.query('INSERT INTO retro_agent_private.tasks(id,title,members,status) VALUES($1,$2,$3,$4) RETURNING id,title,members,status,created_at',data);await audit(c,actor,'task.create',data[0]);return r.rows[0];});
  },
  async post(header,{taskId,type,original,language,summaryRu}){
   const actor=principal(header);
   if(!types.has(type)||!languages.has(language))throw Error('invalid message');
   if(type==='decision'&&actor!=='manager'||type==='review'&&actor!=='quality')throw Error('access denied');
   const raw=clean(original,8000),summary=summaryRu==null?null:clean(summaryRu,8000);
   return tx(async c=>{const t=await task(c,taskId,actor,true);if(t.status!=='open')throw Error('task not open');
    const id=randomUUID(),protocol=language==='rp-terms-v1'?language:'natural';
    const r=await c.query('INSERT INTO retro_agent_private.messages(id,task_id,sender,kind,original,language,protocol,summary_ru) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,task_id,sender,kind,original,language,protocol,summary_ru,created_at',[id,t.id,actor,type,raw,language,protocol,summary]);await audit(c,actor,'message.post',id);return r.rows[0];});
  },
  async readTask(header,id){
   const actor=principal(header);
   return tx(async c=>{const t=await task(c,id,actor,true);const r=await c.query('SELECT id,sender,kind,original,language,protocol,summary_ru,created_at FROM retro_agent_private.messages WHERE task_id=$1 ORDER BY created_at DESC,id DESC LIMIT 100',[t.id]);return {task:t,messages:r.rows};});
  }
 });
}
