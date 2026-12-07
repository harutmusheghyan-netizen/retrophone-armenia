// Read only explicitly approved public archive text files; never follow redirects to arbitrary hosts.
export async function readArchiveText(id,name,{approved=false,fetcher=fetch,maxBytes=2000000}={}){
 if(!approved)throw Error('Access and rights review required');
 if(!/^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,149}$/.test(id)||typeof name!=='string'||!/^[-\w .]+\.txt$/i.test(name))throw Error('Unsupported identifier or format');
 const url='https://archive.org/download/'+encodeURIComponent(id)+'/'+encodeURIComponent(name);
 let target=url;
 for(let i=0;i<4;i++){
 const r=await fetcher(target,{redirect:'manual',signal:AbortSignal.timeout(15000)});
 if([301,302,303,307,308].includes(r.status)){
 const next=new URL(r.headers.get('location'),target);
 if(next.protocol!=='https:'||!/(^|\.)archive\.org$/.test(next.hostname)||next.username||next.password||next.port)throw Error('Unsafe redirect');
 target=next.href;continue;
 }
 if(!r.ok||!r.body)throw Error('Download failed '+r.status);
 const type=r.headers.get('content-type')||'';
 if(!/^(text\/plain|application\/octet-stream)(;|$)/i.test(type))throw Error('Unexpected content type');
 const reader=r.body.getReader();const decoder=new TextDecoder('utf-8',{fatal:true});let bytes=0,text='';
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>Math.min(maxBytes,2000000))throw Error('Document too large');text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{await reader.cancel().catch(()=>{});}
 if(text.includes('\u0000'))throw Error('Binary content');
 return {text,bytes,source:url,status:'unverified_document_text'};
 }
 throw Error('Too many redirects');
}
