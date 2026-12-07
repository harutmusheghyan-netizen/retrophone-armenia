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
