// Read authorized local bytes once per content hash and extraction profile.
import {createHash} from 'node:crypto';
import {extractDocument,maxDocumentBytes} from './document-reader.mjs';
import {validateOcrOptions} from './ocr.mjs';
import {indexDocument} from './document-index.mjs';
const PROFILE_VERSION='research-v4-reader-1';
export async function indexApprovedBytes(store,{bytes,source,title='',format,approved=false,ocr=false,encoding='utf-8'},{extract=extractDocument}={}){
 if(approved!==true)throw Error('Access and rights review required');
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>maxDocumentBytes)throw Error('Invalid document size');
 format=String(format).toLowerCase();
 if(!['txt','pdf','djvu','epub','fb2'].includes(format))throw Error('Unsupported format');
 const options=validateOcrOptions(ocr);
 if(format==='txt'&&bytes.length>2_000_000)throw Error('Text too large');
 const contentHash=createHash('sha256').update(bytes).digest('hex');
 const profile=JSON.stringify({version:format==='djvu'?(options?'research-v4-djvu-ocr-1':'research-v4-djvu-page-reader-2'):PROFILE_VERSION,format,ocr:options,encoding:format==='txt'?encoding:undefined});
 const cached=store.findReading(source,contentHash,profile);
 if(cached)return {documentId:cached,cached:true,complete:true};
 let result;
 if(format==='txt'){
  const text=new TextDecoder(encoding,{fatal:true}).decode(bytes);
  if(text.includes('\0'))throw Error('Binary content');
  result={text,status:'unverified_document_text'};
 }else result=await extract(bytes,format,{approved:true,ocr:options??false});
 if(result.status==='needs_ocr')return {documentId:null,cached:false,complete:false,ocrReport:result.ocrReport};
 const doc=indexDocument({source,title,format,...(format==='txt'?{text:result.text}:{sections:result.sections})});
 // Do not treat interrupted or incomplete OCR jobs as cache hits.
 const complete=!(result.ocrReport?.unresolved?.length||result.ocrReport?.errors?.length);
 const saved=store.saveDocument(doc,{cache:{contentHash,profile,complete}});
 return {...saved,cached:false,complete,ocrReport:result.ocrReport};
}
