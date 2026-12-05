import {authorizeRequest} from "./http-authorization.mjs";
// Dependencies are injected by the MCP server entrypoint.
export function createSecureHandler({authenticate,makeServer,Transport,managerOnly=true}) {
 return async function handle(req,res) {
  res.setHeader("Cache-Control","no-store");
  const origin=req.headers.origin;
  if(origin && origin!=="https://"+req.headers.host) return send(res,403,{error:"Origin not allowed"});
  if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed"});}
  try {
   const decision=authorizeRequest(req,authenticate,{managerOnly});
   if(decision.status!==200){
    if(decision.status===401)res.setHeader("WWW-Authenticate",'Bearer realm="retrophone-mcp"');
    console.log(JSON.stringify({event:"agent_auth_denied",at:new Date().toISOString(),status:decision.status}));
    return send(res,decision.status,decision.body);
   }
   const server=makeServer(decision.role);
   const transport=new Transport({sessionIdGenerator:undefined,enableJsonResponse:true});
   res.on("close",()=>{void server.close().catch(()=>{});});
   await server.connect(transport);
   await transport.handleRequest(req,res,req.body);
  } catch(e){if(!res.headersSent)send(res,500,{error:"Internal error"});}
 };
}
function send(res,status,body){res.statusCode=status;res.setHeader("Content-Type","application/json");res.end(JSON.stringify(body));}
