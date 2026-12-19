import {extractDocument,maxDocumentBytes} from './document-reader.mjs';
export async function readArchiveDocument(id,name,{approved=false,fetcher=fetch,extract=extractDocument,ocr=false}={}){
 if(approved!==true)throw Error('Access and rights review required');
 if(typeof id!=='string'||!/^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,149}$/.test(id)||typeof name!=='string'||name.length>240||!/^[-\p{L}\p{M}\p{N}_ .()]+\.(pdf|djvu|epub|fb2)$/iu.test(name))throw Error('Unsupported identifier or format');
 const source='https://archive.org/download/'+encodeURIComponent(id)+'/'+encodeURIComponent(name);
 let target=source;
 for(let i=0;i<4;i++){
  const r=await fetcher(target,{redirect:'manual',signal:AbortSignal.timeout(30000)});
  if([301,302,303,307,308].includes(r.status)){
   const next=new URL(r.headers.get('location'),target);
   if(next.protocol!=='https:'||!/(^|\.)archive\.org$/.test(next.hostname)||next.username||next.password||next.port)throw Error('Unsafe redirect');
   target=next.href;continue;
  }
  if(!r.ok||!r.body)throw Error('Download failed '+r.status);
  const size=Number(r.headers.get('content-length'));
  if(size>maxDocumentBytes)throw Error('Document too large');
  const reader=r.body.getReader(),buffers=[];let total=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>maxDocumentBytes)throw Error('Document too large');buffers.push(value);}}
  finally{await reader.cancel().catch(()=>{});}
  const format=name.split('.').pop().toLowerCase();
  return {...await extract(Buffer.concat(buffers),format,{approved:true,ocr}),source,bytes:total};
 }
 throw Error('Too many redirects');
}
