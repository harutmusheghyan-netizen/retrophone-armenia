// RetroPhone Agent Network 0.1 — isolated, in-memory domain prototype.
// No network, credentials, production writes or automatic execution.
import { randomUUID } from 'node:crypto';
const ROLES = new Set(['manager','research','translation','news','image','quality']);
const TYPES = new Set(['request','finding','proposal','review','decision','status']);
const LANGS = new Set(['ru','hy','en']);
const TERMS = Object.freeze({REQ:'Запрос',FIND:'Результат исследования',ACK:'Подтверждение получения',REVIEW:'Проверка качества',READY:'Готово',HOLD:'Приостановлено'});
const text = (v, max=8000) => { if(typeof v!=='string'||!v.trim()||v.length>max) throw Error('invalid text'); return v.trim(); };
const copy = v => structuredClone(v);
export function decodeTerms(raw) {
  const tokens=text(raw).split(/\s+/);
  const unknown=tokens.filter(t=>!Object.hasOwn(TERMS,t));
  return {status:unknown.length?'partial':'decoded',ru:tokens.map(t=>TERMS[t]??'['+t+']').join(' · '),unknown};
}
export class AgentNetwork {
  #tasks=new Map(); #messages=[]; #knowledge=[]; #audit=[]; #paused=new Set();
  // Principal MUST be supplied by a trusted server auth adapter, not request body.
  #role(p){if(!p||!ROLES.has(p.role)||this.#paused.has(p.role))throw Error('access denied');return p.role;}
  #owner(p){if(p?.role!=='owner')throw Error('owner required');}
  #log(actor,action,id){this.#audit.push({id:randomUUID(),actor,action,target:id,at:new Date().toISOString()});}
  #task(id,role){const t=this.#tasks.get(id);if(!t||!t.members.includes(role))throw Error('task access denied');return t;}
  createTask(p,{title,members}){
    if(this.#role(p)!=='manager')throw Error('manager required');
    if(!Array.isArray(members)||members.some(r=>!ROLES.has(r)))throw Error('invalid members');
    const t={id:randomUUID(),title:text(title,300),members:[...new Set(['manager','quality',...members])],status:'open',createdAt:new Date().toISOString()};
    this.#tasks.set(t.id,t);this.#log('manager','task.create',t.id);return copy(t);
  }
  post(p,{taskId,type,original,language,summaryRu,protocol='natural'}){
    const role=this.#role(p),t=this.#task(taskId,role);
    if(t.status!=='open'||!TYPES.has(type)||!['natural','rp-terms-v1'].includes(protocol))throw Error('invalid message');
    if(type==='decision'&&role!=='manager')throw Error('manager required');
    if(type==='review'&&role!=='quality')throw Error('quality required');
    if(protocol==='natural'&&!LANGS.has(language))throw Error('unsupported language');
    const raw=text(original), translated=protocol==='rp-terms-v1'?decodeTerms(raw):language==='ru'?{status:'original',ru:raw,unknown:[]}:{status:'pending',ru:null,unknown:[]};
    const m={id:randomUUID(),taskId,sender:role,type,original:raw,language:protocol==='rp-terms-v1'?'rp-terms-v1':language,protocol,translation:translated,summaryRu:summaryRu?text(summaryRu):null,createdAt:new Date().toISOString()};
    this.#messages.push(m);this.#log(role,'message.post',m.id);return copy(m);
  }
  translate(p,{messageId,language,translation,unresolved=[]}){
    const role=this.#role(p);if(role!=='translation')throw Error('translation required');
    const m=this.#messages.find(x=>x.id===messageId);if(!m)throw Error('message missing');this.#task(m.taskId,role);
    if(!LANGS.has(language)||!Array.isArray(unresolved)||unresolved.length>100)throw Error('invalid translation');
    const result={language,text:text(translation),unresolved:unresolved.map(x=>text(x,200)),status:unresolved.length?'partial':'provided',by:role,at:new Date().toISOString()};
    m.translations??=[];m.translations.push(result);this.#log(role,'message.translate',m.id);return copy(result);
  }
  proposeKnowledge(p,{taskId,claim,sources,messageIds}){
    const role=this.#role(p);this.#task(taskId,role);
    if(!Array.isArray(sources)||!sources.length||sources.length>30||!Array.isArray(messageIds)||!messageIds.length)throw Error('evidence required');
    const urls=sources.map(x=>{const u=new URL(text(x,2000));if(u.protocol!=='https:'||u.username||u.password)throw Error('invalid source');return u.href;});
    if(messageIds.some(id=>!this.#messages.some(m=>m.id===id&&m.taskId===taskId)))throw Error('invalid evidence');
    const k={id:randomUUID(),taskId,claim:text(claim),sources:urls,messageIds:[...new Set(messageIds)],author:role,status:'proposed',createdAt:new Date().toISOString()};
    this.#knowledge.push(k);this.#log(role,'knowledge.propose',k.id);return copy(k);
  }
  reviewKnowledge(p,{id,approved,rationale}){
    const role=this.#role(p);if(role!=='quality'||typeof approved!=='boolean')throw Error('quality required');
    const k=this.#knowledge.find(x=>x.id===id);if(!k||k.status!=='proposed'||k.author===role)throw Error('independent review required');this.#task(k.taskId,role);
    k.review={by:role,approved,rationale:text(rationale),at:new Date().toISOString()};k.status=approved?'reviewed':'rejected';this.#log(role,'knowledge.review',id);return copy(k);
  }
  acceptKnowledge(p,id){
    if(this.#role(p)!=='manager')throw Error('manager required');
    const k=this.#knowledge.find(x=>x.id===id);if(!k||k.status!=='reviewed'||k.author==='manager')throw Error('review and independent acceptance required');this.#task(k.taskId,'manager');k.status='accepted';this.#log('manager','knowledge.accept',id);return copy(k);
  }
  readTask(p,id){const r=this.#role(p);const t=this.#task(id,r);return copy({task:t,messages:this.#messages.filter(m=>m.taskId===id),knowledge:this.#knowledge.filter(k=>k.taskId===id)});}
  pause(p,role,paused=true){this.#owner(p);if(!ROLES.has(role)||typeof paused!=='boolean')throw Error('invalid role');paused?this.#paused.add(role):this.#paused.delete(role);this.#log('owner',paused?'agent.pause':'agent.resume',role);}
  exportOwner(p){this.#owner(p);return copy({version:'0.1.0',tasks:[...this.#tasks.values()],messages:this.#messages,knowledge:this.#knowledge,audit:this.#audit,paused:[...this.#paused]});}
}
