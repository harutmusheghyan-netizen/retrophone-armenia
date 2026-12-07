// Versioned owner-reviewed vocabulary. No model calls or network access.
import {randomUUID} from 'node:crypto';
const roles=new Set(['manager','research','translation','news','image','quality']);
const langs=['ru','hy','en'];
function clean(v,n){if(typeof v!=='string'||!v.trim()||v.length>n)throw Error('invalid text');return v.trim();}
export class Glossary {
 #entries=[]; #audit=[];
 #owner(p){if(p?.role!=='owner')throw Error('owner required');}
 propose(p,{token,meanings,example}){
  if(!roles.has(p?.role))throw Error('agent required');
  const key=clean(token,64);
  if(!/^[A-Z][A-Z0-9_.:-]{0,63}$/.test(key))throw Error('invalid token');
  const values=Object.fromEntries(langs.map(l=>[l,clean(meanings?.[l],500)]));
  const entry={id:randomUUID(),token:key,meanings:values,example:clean(example,1500),version:1+Math.max(0,...this.#entries.filter(e=>e.token===key).map(e=>e.version)),status:'proposed',author:p.role,at:new Date().toISOString()};
  this.#entries.push(entry);this.#audit.push({action:'propose',id:entry.id,actor:p.role,at:entry.at});return structuredClone(entry);
 }
 review(p,id,{approved,rationale}){
  this.#owner(p);
  const e=this.#entries.find(x=>x.id===id);
  if(!e||e.status!=='proposed'||typeof approved!=='boolean')throw Error('invalid review');
  const reason=clean(rationale,1500);
  e.status=approved?'approved':'rejected';e.review={rationale:reason,by:'owner',at:new Date().toISOString()};
  this.#audit.push({action:e.status,id,actor:'owner',at:e.review.at});return structuredClone(e);
 }
 decode(raw,language='ru'){
  if(!langs.includes(language))throw Error('unsupported language');
  const original=clean(raw,8000),tokens=original.split(/\s+/);
  const parts=tokens.map(token=>{const e=this.#entries.filter(x=>x.token===token&&x.status==='approved').sort((a,b)=>b.version-a.version)[0];return e?{token,text:e.meanings[language],version:e.version}:{token,text:null,version:null};});
  return {original,language,status:parts.some(p=>p.text===null)?'partial':'decoded',parts};
 }
 exportOwner(p){this.#owner(p);return structuredClone({entries:this.#entries,audit:this.#audit});}
}
