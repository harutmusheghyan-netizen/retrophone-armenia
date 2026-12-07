// Read-only owner dashboard adapter; not deployed.
// A trusted, separate owner verifier is required; agent manager is not owner.
const tables=Object.freeze({
 tasks:'SELECT id,title,members,status,created_at FROM retro_agent_private.tasks ORDER BY created_at DESC,id DESC LIMIT $1',
 messages:'SELECT id,task_id,sender,kind,original,language,protocol,summary_ru,created_at FROM retro_agent_private.messages ORDER BY created_at DESC,id DESC LIMIT $1',
 translations:'SELECT id,message_id,language,translated_text,unresolved,author,created_at FROM retro_agent_private.translations ORDER BY created_at DESC,id DESC LIMIT $1',
 knowledge:'SELECT id,task_id,author,claim,sources,status,review,created_at FROM retro_agent_private.knowledge ORDER BY created_at DESC,id DESC LIMIT $1',
 glossary:'SELECT id,protocol,token,meanings,review_status,version FROM retro_agent_private.glossary ORDER BY token,version DESC LIMIT $1',
 audit:'SELECT id,actor,action,target,created_at FROM retro_agent_private.audit ORDER BY created_at DESC,id DESC LIMIT $1'
});
export function makeOwnerReader({pool,verifyOwner}){
 if(typeof pool?.connect!=='function'||typeof verifyOwner!=='function')throw Error('configuration required');
 return async function read(credential,section,limit=50){
  if(await verifyOwner(credential)!==true)throw Error('owner access denied');
  if(!Object.hasOwn(tables,section)||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('invalid query');
  const c=await pool.connect();
  try{await c.query('BEGIN READ ONLY');const r=await c.query(tables[section],[limit]);await c.query('COMMIT');return {section,rows:r.rows,limit};}
  catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
 };
}
