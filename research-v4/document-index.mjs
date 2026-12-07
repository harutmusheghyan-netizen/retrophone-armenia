import {createHash} from 'node:crypto';
const tokens=s=>String(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
export function indexDocument({source,text,title='',format='txt'}){
 if(typeof source!=='string'||!/^https:\/\//.test(source)||typeof text!=='string'||text.length>2000000)throw Error('Invalid document');
 const id=createHash('sha256').update(source+'\0'+text).digest('hex');
 const chunks=[];const chars=Array.from(text);
 for(let start=0;start<chars.length;start+=1000){
 const body=chars.slice(start,start+1200).join('');
 if(!body.trim())continue;
 const terms=Object.create(null);for(const t of tokens(body))terms[t]=(terms[t]||0)+1;
 chunks.push({id:id+':'+start,documentId:id,source,title,format,start,text:body,terms});
 }
 return {id,source,title,format,chunks,status:'unverified_document_text'};
}
export function searchIndex(documents,query,limit=20){
 const q=[...new Set(tokens(query))];if(!q.length)return [];
 return documents.flatMap(d=>d.chunks).map(c=>({c,score:q.reduce((n,t)=>n+Math.log1p(c.terms[t]||0),0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,Math.max(0,Math.min(100,limit))).map(({c,score})=>({documentId:c.documentId,source:c.source,title:c.title,format:c.format,start:c.start,text:c.text,score,status:'unverified_document_text'}));
}
