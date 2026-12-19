import {createHash} from 'node:crypto';
export const tokenizeTerms=s=>String(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)||[];
export function indexDocument({source,text,title='',format='txt',sections}){
 if(typeof source!=='string'||!/^https:\/\//.test(source))throw Error('Invalid document');
 const legacy=sections===undefined;
 if(legacy)sections=[{text}];
 if(!Array.isArray(sections)||!sections.length||sections.length>2000||sections.some(s=>typeof s.text!=='string'||(!legacy&&(!s.locator||!['page','section','document'].includes(s.locator.type)||!Number.isSafeInteger(s.locator.number)||s.locator.number<1))))throw Error('Invalid document');
 if(sections.reduce((n,s)=>n+s.text.length,0)>2000000)throw Error('Invalid document');
 const id=createHash('sha256').update(source+'\0'+(legacy?text:JSON.stringify(sections))).digest('hex');
 const chunks=[];let offset=0;
 for(const section of sections){
  const chars=Array.from(section.text);
  for(let start=0;start<chars.length;start+=1000){
   const body=chars.slice(start,start+1200).join('');
   if(!body.trim())continue;
   const terms=Object.create(null);for(const t of tokenizeTerms(body))terms[t]=(terms[t]||0)+1;
   chunks.push({id:id+':'+(offset+start),documentId:id,source,title,format,start:offset+start,text:body,terms,...(!legacy?{locator:section.locator,sectionOffset:start,...(section.extractionMethod==='ocr'?{extractionMethod:'ocr',ocrConfidence:section.ocrConfidence,ocrLanguages:section.ocrLanguages}:{})}:{})});
  }
  offset+=chars.length+1;
 }
 return {id,source,title,format,chunks,status:'unverified_document_text'};
}
export function searchIndex(documents,query,limit=20){
 const q=[...new Set(tokenizeTerms(query))];if(!q.length)return [];
 return documents.flatMap(d=>d.chunks).map(c=>{
  const counts=q.map(t=>Object.hasOwn(c.terms,t)?c.terms[t]:0);
  const coverage=counts.filter(x=>x>0).length/q.length;
  return {c,score:coverage*(1+counts.reduce((n,t)=>n+Math.log1p(t),0))};
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.c.start-b.c.start).slice(0,Math.max(0,Math.min(100,limit))).map(({c,score})=>({documentId:c.documentId,source:c.source,title:c.title,format:c.format,start:c.start,text:c.text,score,status:'unverified_document_text',...(c.locator?{locator:c.locator,sectionOffset:c.sectionOffset,...(c.extractionMethod==='ocr'?{extractionMethod:'ocr',ocrConfidence:c.ocrConfidence,ocrLanguages:c.ocrLanguages}:{})}:{})}));
}
