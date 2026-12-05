const roles=new Set(["manager","catalog","translation","news","images","quality_security"]);
export function createAuditWriter({insert, sleep=ms=>new Promise(r=>setTimeout(r,ms)), onFailure=()=>{}}){
 if(typeof insert!=="function") throw new TypeError("insert adapter required");
 return async function write(e){
  if(!e || typeof e.eventId!=="string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(e.eventId) ||
     typeof e.at!=="string" || !Number.isFinite(Date.parse(e.at)) ||
     typeof e.version!=="string" || !/^\d+\.\d+\.\d+$/.test(e.version) ||
     !(e.role===null || roles.has(e.role)) ||
     typeof e.tool!=="string" || !/^[a-zA-Z0-9_.-]{1,128}$/.test(e.tool) ||
     typeof e.ok!=="boolean" || !Number.isFinite(e.elapsedMs) || e.elapsedMs<0 || e.elapsedMs>=86400000)
   throw new TypeError("Invalid audit event");
  const row=Object.freeze({event_id:e.eventId,at:new Date(e.at).toISOString(),version:e.version,role:e.role,tool:e.tool,ok:e.ok,elapsed_ms:e.elapsedMs});
  // Adapter must use parameterized INSERT and ON CONFLICT(event_id) DO NOTHING.
  for(let attempt=0;attempt<3;attempt++){
   try { await insert(row); return {ok:true}; }
   catch { if(attempt<2) await sleep(100*2**attempt); }
  }
  await onFailure({event:"mcp_audit_write_failed",eventId:row.event_id});
  return {ok:false};
 };
}
