import {indexDocument,searchIndex} from './document-index.mjs';
import {readArchiveText} from './archive-text.mjs';
export async function ingestApprovedText(items,{reader=readArchiveText}={}){
 const documents=new Map(),errors=[];
 for(const item of items.slice(0,20)){
 try{
 if(item.approved!==true)throw Error('Approval required');
 const result=await reader(item.id,item.name,{approved:true,encoding:item.encoding||'utf-8'});
 const doc=indexDocument({source:result.source,text:result.text,title:item.title||item.name,format:'txt'});
 documents.set(doc.id,doc);
 }catch(e){errors.push({name:item.name,error:String(e.message??e)});}
 }
 return {documents:[...documents.values()],errors};
}
export {searchIndex};

// Existing TXT API remains unchanged. Mixed-format ingestion is explicit and bounded.
import {readArchiveDocument} from './archive-binary.mjs';
export async function ingestApprovedDocuments(items,{reader=readArchiveDocument,textReader=readArchiveText,store}={}){
 const documents=new Map(),errors=[],diagnostics=[];
 for(const item of items.slice(0,20)){
  try{
   if(item.approved!==true)throw Error('Approval required');
   const format=item.name.split('.').pop().toLowerCase();
   const result=format==='txt'?await textReader(item.id,item.name,{approved:true,encoding:item.encoding||'utf-8'}):await reader(item.id,item.name,{approved:true,ocr:item.ocr??false});
   if(result.ocrReport)diagnostics.push({name:item.name,ocrReport:result.ocrReport});
   if(result.status==='needs_ocr')throw Error('needs_ocr');
   const doc=indexDocument({source:result.source,title:item.title||item.name,format,...(format==='txt'?{text:result.text}:{sections:result.sections})});
   if(store)store.saveDocument(doc);
   documents.set(doc.id,doc);
  }catch(e){errors.push({name:item?.name,error:String(e.message??e)});}
 }
 return {documents:[...documents.values()],errors,diagnostics};
}
