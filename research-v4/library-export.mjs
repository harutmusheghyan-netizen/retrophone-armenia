// Normalize and fingerprint an indexed record, never its mutable indexed_at timestamp.
import {createHash} from 'node:crypto';
const HASH=/^[a-f0-9]{64}$/;
const validInt=n=>Number.isSafeInteger(n)&&n>=0&&n<=2147483647;
function validSource(s){
 if(typeof s!=='string'||s.length>4096)return false;
 try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}
}
export function normalizeLibraryExport(record){
 const d=record?.document,c=record?.chunks;
 if(!d||typeof d.id!=='string'||!HASH.test(d.id)||!validSource(d.source)||typeof d.title!=='string'||d.title.length>1000||!['txt','pdf','djvu','epub','fb2'].includes(d.format)||!Array.isArray(c)||!c.length||c.length>4000)throw Error('Invalid document export');
 const offsets=new Set();let size=0;
 const chunks=c.map(x=>{
  if(!x||x.document_id!==d.id||!validInt(x.start_offset)||offsets.has(x.start_offset)||typeof x.body!=='string'||!x.body.trim()||x.body.includes('\0')||Array.from(x.body).length>1200)throw Error('Invalid document export');
  offsets.add(x.start_offset);size+=x.body.length;
  const raw=x.locator??null;let locator=null;
  if(raw!==null){
   if(!['page','section','document'].includes(raw.type)||!validInt(raw.number)||raw.number<1||!validInt(x.section_offset)||(raw.label!==undefined&&(typeof raw.label!=='string'||raw.label.length>1000)))throw Error('Invalid locator');
   locator={type:raw.type,number:raw.number,...(raw.label!==undefined?{label:raw.label}:{})};
  }else if(x.section_offset!=null)throw Error('Invalid locator');
  const method=x.extraction_method??null;
  if(![null,'native','ocr'].includes(method))throw Error('Invalid extraction method');
  const conf=x.ocr_confidence==null?null:Number(x.ocr_confidence),langs=x.ocr_languages??null;
  if(method==='ocr'){
   if(!locator||x.ocr_confidence==null||!['string','number'].includes(typeof x.ocr_confidence)||String(x.ocr_confidence).trim()===''||!Number.isFinite(conf)||conf<0||conf>100||typeof langs!=='string'||!/^([a-z]{3})(\+[a-z]{3}){0,4}$/.test(langs))throw Error('Invalid OCR provenance');
  }else if(conf!==null||langs!==null)throw Error('Invalid OCR provenance');
  return {document_id:d.id,start_offset:x.start_offset,body:x.body,locator,section_offset:x.section_offset??null,extraction_method:method,ocr_confidence:conf,ocr_languages:langs};
 }).sort((a,b)=>a.start_offset-b.start_offset);
 if(size>2500000)throw Error('Invalid document export');
 return {document:{id:d.id,source:d.source,title:d.title,format:d.format},chunks};
}
export function fingerprintLibraryExport(record){
 return createHash('sha256').update(JSON.stringify(normalizeLibraryExport(record))).digest('hex');
}
