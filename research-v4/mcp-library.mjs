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

import {semanticSearch,searchSemanticIndex} from './semantic-search.mjs';
export const librarySemanticSearchTool={
 ...librarySearchTool,
 name:'research_library_semantic_search',
 description:'Find passages in authorized books using multilingual concept/synonym matching. Scores are relevance, not factual confidence.'
};
export function createLibrarySemanticSearchHandler(getDocuments){
 return makeSearchHandler(async(query,limit)=>searchSemanticIndex(await getDocuments(),query,{limit}));
}
export function createStoredLibrarySemanticSearchHandler(store){
 return makeSearchHandler((query,limit)=>semanticSearch((q,n)=>store.search(q,n),query,{limit}));
}

import {latentSearch} from './latent-search.mjs';
export const libraryLatentSearchTool={
 ...librarySearchTool,
 name:'research_library_latent_search',
 description:'Optional local statistical semantic search (LSA) over 3–500 indexed passages. Scores describe association, not verified facts.'
};
export function createStoredLibraryLatentSearchHandler(store){
 return makeSearchHandler((query,limit)=>latentSearch(store.latentCorpus(),query,{limit}));
}
