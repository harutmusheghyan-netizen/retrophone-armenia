// Targets @modelcontextprotocol/sdk v1.x (existing RetroPhone MCP uses 1.26.0).
// The host supplies its existing zod instance and authenticated principal authorization.
import {librarySearchTool,librarySemanticSearchTool,libraryEvidenceReportTool,libraryAcquisitionStatusTool,createStoredLibrarySearchHandler,createStoredLibrarySemanticSearchHandler,createStoredLibraryEvidenceReportHandler,createLibraryAcquisitionStatusHandler} from './mcp-library.mjs';
const safeError=()=>({isError:true,content:[{type:'text',text:JSON.stringify({status:'unavailable_or_forbidden'})}]});
export function registerResearchLibraryTools(server,{z,store,queue,getReviewedSources,authorize}={}){
 if(typeof server?.registerTool!=='function'||!z||!store||typeof authorize!=='function')throw Error('Existing authenticated MCP server and explicit authorization required');
 const queryShape={query:z.string().min(1).max(500),limit:z.number().int().min(1).max(20).optional()};
 const ro={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
 const installed=[];
 function register(descriptor,shape,handler){
  server.registerTool(descriptor.name,{description:descriptor.description,inputSchema:shape,annotations:ro},async(args,extra)=>{
   try{
    if(await authorize({tool:descriptor.name,extra})!==true)return safeError();
    return await handler(args);
   }catch{return safeError();}
  });installed.push(descriptor.name);
 }
 register(librarySearchTool,queryShape,createStoredLibrarySearchHandler(store));
 register(librarySemanticSearchTool,queryShape,createStoredLibrarySemanticSearchHandler(store));
 register(libraryEvidenceReportTool,{model:z.string().min(1).max(120)},createStoredLibraryEvidenceReportHandler(store,getReviewedSources));
 if(queue)register(libraryAcquisitionStatusTool,{},createLibraryAcquisitionStatusHandler(queue));
 // External metadata discovery intentionally not registered on the live MCP host;
 // local operator panel invokes it explicitly and cannot approve downloads.
 return installed;
}
