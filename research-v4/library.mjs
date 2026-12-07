// Public library discovery; metadata is not verified technical evidence.
export async function searchLibrary(query,{fetcher=fetch}={}){
 const providers=[
 ['Internet Archive','https://archive.org/advancedsearch.php', {q:query+' AND mediatype:texts','fl[]':['identifier','title'],'rows':'20','output':'json'},d=>(d.response?.docs??[]).filter(x=>x.identifier).map(x=>({title:x.title,url:'https://archive.org/details/'+encodeURIComponent(x.identifier)}))],
 ['Open Library','https://openlibrary.org/search.json',{q:query,limit:'20',fields:'key,title'},d=>(d.docs??[]).filter(x=>/^(?:\/works\/)?OL\d+W$/.test(x.key)).map(x=>({title:x.title,url:'https://openlibrary.org/works/'+x.key.split('/').pop()}))],
 ['Google Books','https://www.googleapis.com/books/v1/volumes',{q:query,maxResults:'20'},d=>(d.items??[]).map(x=>({title:x.volumeInfo?.title,url:x.volumeInfo?.infoLink,access:x.accessInfo?.viewability})).filter(x=>x.url)]
 ];
 const settled=await Promise.allSettled(providers.map(async ([provider,base,params,parse])=>{
 const u=new URL(base);for(const [k,v] of Object.entries(params))for(const item of Array.isArray(v)?v:[v])u.searchParams.append(k,item);
 const r=await fetcher(u,{signal:AbortSignal.timeout(12000),headers:{Accept:'application/json'}});
 if(!r.ok)throw Error(provider+' HTTP '+r.status);
 return parse(await r.json()).map(x=>({...x,provider,evidenceStatus:'unverified_metadata'}));
 }));
 return {candidates:settled.flatMap(x=>x.status==='fulfilled'?x.value:[]),errors:settled.flatMap((x,i)=>x.status==='rejected'?[{provider:providers[i][0],error:String(x.reason?.message??x.reason)}]:[])};
}
