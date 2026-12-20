import {localeOf,translate,number,translateError} from './i18n.mjs';
const $=id=>document.getElementById(id),status=$('status'),langSelect=$('language');
const states=new Set(['pending_review','ready','running','retry','indexed','needs_ocr','blocked','failed']);
const fieldNames=new Set(['battery_capacity_mah','battery_voltage_v','weight_g','display_diagonal_in','internal_storage']);
const providerNames=new Set(['loc','crossref','gallica','europeana','dnb','ndl','openlibrary','smg','nlk','nlc','nlkPortal','nokiaDesign','siemensHistory','samsungManuals','sonyManuals','huaweiManuals','mobileMuseum']);
let lang='ru';
try{lang=localeOf(localStorage.getItem('retrophone.researchLibrary.language'));}catch{}
const t=(key,values)=>translate(lang,key,values),n=value=>number(lang,value);
const provider=(id,fallback)=>providerNames.has(id)?t(id):String(fallback??id??t('unknownSource'));
const model={status:null,results:null,webError:false,webAttempts:[],discovery:null,evidence:null,message:null};
const drafts=new Map();
let running=false;
function el(tag,text,cls){const node=document.createElement(tag);if(text!==undefined)node.textContent=String(text);if(cls)node.className=cls;return node;}
function link(url){try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)return el('span',t('invalidLink'),'muted');const a=el('a',u.hostname+' · '+t('source'));a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a;}catch{return el('span',t('unknownSource'),'muted');}}
function detail(value){const box=el('details');box.append(el('summary',t('technicalDetails')),el('p',value));return box;}
function failure(code){const e=new Error(code);e.code=code;return e;}
async function api(path,input){
 const opts=input===undefined?{}:{method:'POST',headers:{'content-type':'application/json','x-library-ui':'1'},body:JSON.stringify(input)};
 let r;try{r=await fetch(path,opts);}catch{throw failure('NETWORK');}
 if(r.status===401)throw failure('AUTH_REQUIRED');
 let d;try{d=await r.json();}catch{throw failure('OPERATION_FAILED');}
 if(!r.ok)throw failure(d.code??'OPERATION_FAILED');
 return d;
}
function render(container,items,renderItem){container.replaceChildren();if(!items.length){container.append(el('p',t('empty'),'empty'));return;}for(const item of items){const row=el('div',undefined,'item');renderItem(row,item);container.append(row);}}
function displayMessage(){const m=model.message;status.textContent=m?(m.code?translateError(lang,m.code):t(m.key)):'';}
function setMessage(message){model.message=message;displayMessage();}
function setBusy(value){running=value;document.querySelectorAll('main button').forEach(b=>b.disabled=value);}
async function action(fn){if(running)return;setBusy(true);setMessage({key:'working'});try{await fn();setMessage({key:'done'});}catch(e){setMessage({code:e.code??'OPERATION_FAILED'});}finally{setBusy(false);}}
function drawStatus(){
 const d=model.status;if(!d)return;
 $('documents').textContent=n(d.library.documents);$('chunks').textContent=n(d.library.chunks);$('pending').textContent=n(d.queue.pending_review??0);$('ready').textContent=n(d.queue.ready??0);
 const caps=d.capabilities,capNodes=[];
 if(caps){
  if(caps.release)capNodes.push(el('span',String(caps.release)));
  for(const fmt of ['pdf','djvu','epub','fb2','txt'])capNodes.push(el('span',fmt.toUpperCase()+' · '+t(caps.formats?.[fmt]?'availableLocal':'missingLocal')));
  for(const [key,lang] of [['eng','en'],['rus','ru'],['hye','hy']])capNodes.push(el('span','OCR '+lang.toUpperCase()+' · '+t(caps.ocr?.pdf&&caps.ocr.languages?.includes(key)?'availableLocal':'missingLocal')));
  for(const [key,lang] of [['eng','en'],['rus','ru'],['hye','hy']])capNodes.push(el('span','OCR DjVu '+lang.toUpperCase()+' · '+t(caps.ocr?.djvu&&caps.ocr.languages?.includes(key)?'availableLocal':'missingLocal')));
 }else capNodes.push(el('span',t('runtimeUnknown')));
 $('capabilities').replaceChildren(...capNodes);
 $('sources').replaceChildren(...d.sources.map(s=>el('span',provider(s.id,s.name)+' · '+t(s.keyRequired?'keyRequired':'metadata'))));
 render($('manual-sources'),d.manualSources??[],(row,s)=>{
  row.append(el('h3',provider(s.id,s.name)),el('p',t('manualOnly'),'muted'),link(s.url));
 });
 const existing=new Set(d.jobs.map(j=>j.key));
 for(const key of drafts.keys())if(!existing.has(key))drafts.delete(key);
 render($('jobs'),d.jobs,(row,j)=>{
  const c=j.candidate;
  row.append(el('h3',c.title),el('p',c.name+' · '+n(Math.round(c.size/1024))+' '+t('kb'),'muted'),el('span',t(j.state==='ready'?'stateReady':states.has(j.state)?j.state:'unknownState'),'tag'),el('p',c.license??t('licenseUnknown'),'muted'),link(c.metadataSource));
  if(j.error)row.append(el('p',t('queueProblem'),'muted'),detail(String(j.error)));
 });
 render($('rights'),d.jobs.filter(j=>['pending_review','blocked','failed'].includes(j.state)),(row,j)=>{
  const c=j.candidate;
  row.append(el('h3',c.title),el('p',c.name,'muted'),el('p',c.license??t('licenseUnknown'),'muted'),link(c.metadataSource));
  if(c.approvalEligible){
   const form=el('form'),note=el('input'),button=el('button',t('approve'));
   note.required=true;note.minLength=10;note.maxLength=1000;note.placeholder=t('note');note.setAttribute('aria-label',t('note'));
   const previous=drafts.get(j.key);if(previous?.fingerprint===c.fingerprint)note.value=previous.value;
   note.addEventListener('input',()=>drafts.set(j.key,{fingerprint:c.fingerprint,value:note.value}));
   form.append(note,button);
   form.addEventListener('submit',e=>{e.preventDefault();action(async()=>{await api('/api/approve',{key:j.key,fingerprint:c.fingerprint,note:note.value});drafts.delete(j.key);await refresh();});});row.append(form);
  }else row.append(el('p',t('rightsIneligible'),'muted'));
 });
}
function drawResults(){
 if(model.results===null)return;
 render($('results'),model.results,(row,x)=>{
  let location='';if(x.locator){const key=['page','section'].includes(x.locator.type)?x.locator.type:'locator';location=t(key)+' '+n(x.locator.number)+' · ';}
  row.append(el('h3',x.title||t('document')));
  if(x.kind==='catalog_metadata')row.append(el('p',provider(x.provider,x.provider)+' · '+t('metadataOnly'),'muted'));
  else row.append(el('p',x.text),el('p',location+t(x.kind==='library_text'?'libraryPassage':x.kind==='web_text'?'webPassage':'unverified'),'muted'));
  row.append(link(x.source));
 });
 if(model.webAttempts.length>1)$('results').append(el('p',t('searchRetried',{source:model.webAttempts[1].sourceName}),'muted'));
 if(model.webError)$('results').append(el('p',t('webUnavailable'),'muted'));
}
function drawDiscovery(){
 const d=model.discovery;if(!d)return;
 if(d.kind==='archive'){
  $('discovery').replaceChildren(el('p',t('filesFound',{count:n(d.count)})));
 }else render($('discovery'),d.candidates,(row,x)=>{
  row.append(el('h3',x.title),el('span',provider(x.provider,x.sourceName)+' · '+t('metadataOnly'),'tag'),el('p',x.rightsMetadata.join('; ')||t('rightsUnknown'),'muted'),link(x.url));
  for(const id of x.archiveIds??[]){
   const b=el('button',t('inspectArchive')+' · '+id,'secondary');
   b.addEventListener('click',()=>action(async()=>{const data=await api('/api/archive-inspect',{id});await refresh();row.append(el('p',data.status==='restricted'?t('archiveRestricted'):t('filesFound',{count:n(data.candidates.length)}),'muted'));}));
   row.append(b);
  }
 });
 if(d.errors?.length)$('discovery').append(el('p',t('sourcesUnavailable',{sources:d.errors.map(x=>provider(x.provider,x.id)).join(', ')}),'muted'));
}
function drawEvidence(){
 const d=model.evidence;if(!d)return;
 const summary=el('p',t('evidenceSummary',{candidates:n(d.unreviewed.length),differences:n(d.observedDifferences.length)}),'muted'),list=el('div');
 render(list,d.unreviewed,(row,x)=>{
  row.append(el('h3',t(fieldNames.has(x.field)?x.field:'unknownField')),el('p',x.quote),link(x.source));
 });
 $('evidence-results').replaceChildren(summary,list);
}
function applyLanguage(value){
 lang=localeOf(value);document.documentElement.lang=lang;document.title=t('pageTitle');langSelect.value=lang;
 try{localStorage.setItem('retrophone.researchLibrary.language',lang);}catch{}
 document.querySelectorAll('[data-i18n]').forEach(node=>node.textContent=t(node.dataset.i18n));
 document.querySelectorAll('[data-i18n-placeholder]').forEach(node=>node.placeholder=t(node.dataset.i18nPlaceholder));
 document.querySelectorAll('[data-i18n-aria]').forEach(node=>node.setAttribute('aria-label',t(node.dataset.i18nAria)));
 drawStatus();drawResults();drawDiscovery();drawEvidence();displayMessage();setBusy(running);
}
async function refresh(){model.status=await api('/api/status');drawStatus();}
langSelect.addEventListener('change',()=>applyLanguage(langSelect.value));
$('refresh').onclick=()=>action(refresh);
$('search').onsubmit=e=>{e.preventDefault();action(async()=>{
 const query=new FormData(e.target).get('query'), webEnabled=$('search-web').checked, language=lang;
 const local=await api('/api/search',{query});
 model.results=local.results;model.webError=false;model.webAttempts=[];drawResults();
 if(webEnabled){
  try{const web=await api('/api/adaptive-search',{query,language});model.results=[...local.results,...web.results];model.webAttempts=web.attempts;model.webError=web.errors.length>0;}
  catch{model.webError=true;}
  drawResults();
 }
});};
$('discover').onsubmit=e=>{e.preventDefault();action(async()=>{const d=await api('/api/discover',{query:new FormData(e.target).get('query')});model.discovery={kind:'international',candidates:d.candidates,errors:d.errors};drawDiscovery();});};
$('archive').onclick=()=>action(async()=>{const query=new FormData($('discover')).get('query');if(!query.trim())throw failure('EMPTY_QUERY');const d=await api('/api/archive-discover',{query});model.discovery={kind:'archive',count:d.candidates.length,errors:d.errors};drawDiscovery();await refresh();});
$('run').onclick=()=>action(async()=>{await api('/api/run',{});await refresh();});
$('evidence').onsubmit=e=>{e.preventDefault();action(async()=>{model.evidence=await api('/api/evidence',{model:new FormData(e.target).get('model')});drawEvidence();});};
applyLanguage(lang);
action(refresh);
