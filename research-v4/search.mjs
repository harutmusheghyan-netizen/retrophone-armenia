// Search provider adapter; credentials remain server-side.
export async function searchBrave(query,{apiKey=process.env.BRAVE_SEARCH_API_KEY,fetcher=fetch}={}){
 if(!apiKey) throw new Error('BRAVE_SEARCH_API_KEY missing');
 const url=new URL('https://api.search.brave.com/res/v1/web/search');
 url.searchParams.set('q',query);url.searchParams.set('count','10');
 const res=await fetcher(url,{headers:{Accept:'application/json','X-Subscription-Token':apiKey},signal:AbortSignal.timeout(12000)});
 if(!res.ok) throw new Error('Search HTTP '+res.status);
 const data=await res.json();
 return (data.web?.results??[]).filter(x=>typeof x.url==='string'&&x.url.startsWith('https://')).map(x=>({url:x.url,title:x.title??'',snippet:x.description??'',query}));
}
export async function discover(queries,{search=searchBrave,maxQueries=9}={}){
 const results=new Map(),errors=[];
 for(const query of queries.slice(0,maxQueries)){
  try{for(const hit of await search(query)){if(!results.has(hit.url))results.set(hit.url,hit);}}
  catch(e){errors.push({query,error:String(e.message??e)});}
 }
 return {status:errors.length===Math.min(queries.length,maxQueries)?'unavailable':errors.length?'partial':'complete',candidates:[...results.values()],errors};
}
