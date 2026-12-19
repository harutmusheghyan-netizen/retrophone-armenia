// Read-only adapter for an existing authenticated MCP server; no registration or deployment here.
import {searchIndex} from './document-index.mjs';
export const librarySearchTool={
 name:'research_library_search',
 description:'Search indexed authorized documents; results are unverified source excerpts, not approved facts.',
 inputSchema:{type:'object',properties:{query:{type:'string',minLength:1,maxLength:500},limit:{type:'integer',minimum:1,maximum:20}},required:['query'],additionalProperties:false}
};
function makeSearchHandler(lookup){
 return async function search(args){
  if(!args||typeof args.query!=='string'||!args.query.trim()||args.query.length>500||Object.keys(args).some(k=>!['query','limit'].includes(k))||(!Number.isInteger(args.limit??10))||(args.limit??10)<1||(args.limit??10)>20)throw Error('Invalid search arguments');
  const results=await lookup(args.query,args.limit??10);
  return {content:[{type:'text',text:JSON.stringify({status:'unverified_document_text',results})}]};
 };
}

export function createLibrarySearchHandler(getDocuments){
 return makeSearchHandler(async(query,limit)=>searchIndex(await getDocuments(),query,limit));
}
// Open the store in read-only mode in an authenticated server/worker.
export function createStoredLibrarySearchHandler(store){
 return makeSearchHandler((query,limit)=>store.search(query,limit));
}
