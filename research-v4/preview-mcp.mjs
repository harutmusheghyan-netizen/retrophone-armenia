// Bind read-only research tools to the existing authenticated SDK v1 host.
// No autonomous server, deployment, credentials, or write tool is created.
import {openPreviewPostgresLibrary} from './postgres-library.mjs';
import {registerResearchLibraryTools} from './mcp-register.mjs';
export async function registerPreviewResearchLibrary(server,{pool,projectRef,z,authorize,getReviewedSources}={}){
 if(typeof server?.registerTool!=='function'||!z||typeof authorize!=='function')throw Error('Existing authenticated host required');
 const store=await openPreviewPostgresLibrary(pool,{projectRef,write:false});
 return registerResearchLibraryTools(server,{store,z,authorize,getReviewedSources});
}
