// Offline, conservative specification-excerpt extraction. No inferred facts or publication.
import {createHash} from 'node:crypto';
import {tokenizeTerms} from './document-index.mjs';
import {semanticSearch} from './semantic-search.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
const norm=s=>tokenizeTerms(s).join(' ');
const contains=(text,phrase)=>(' '+norm(text)+' ').includes(' '+norm(phrase)+' ');
// Restrict numeric extraction to explicit field labels and units. Unknown fields stay unknown.
const fields=[
 {id:'battery_capacity_mah',query:'battery capacity ёмкость аккумулятора մարտկոցի տարողություն',label:'(?:battery capacity|ёмкость аккумулятора|емкость аккумулятора|ёмкость батареи|емкость батареи|մարտկոցի տարողություն|akkukapazität)',unit:'(?:mAh|мА[·⋅]?ч|մԱժ)',canonical:'mAh',range:[1,100000]},
 {id:'battery_voltage_v',query:'battery voltage напряжение аккумулятора մարտկոցի լարում',label:'(?:battery voltage|rated battery voltage|напряжение аккумулятора|напряжение батареи|մարտկոցի լարում|akkuspannung)',unit:'(?:V|В|Վ)',canonical:'V',range:[0.1,100]},
 {id:'weight_g',query:'weight масса вес քաշ',label:'(?:weight|масса|вес|քաշ|gewicht)',unit:'(?:g|г|գ)',canonical:'g',range:[1,100000]},
 {id:'display_diagonal_in',query:'display diagonal диагональ экрана էկրանի անկյունագիծ',label:'(?:display diagonal|screen diagonal|display size|screen size|диагональ экрана|диагональ дисплея|էկրանի անկյունագիծ|bildschirmdiagonale)',unit:'(?:inches|inch|in|дюйма|дюймов|дюйм|դյույմ|["″])',canonical:'in',range:[0.1,100]},
 {id:'internal_storage',query:'internal storage внутренняя память ներքին հիշողություն',label:'(?:internal storage|internal memory|внутренняя память|объём внутренней памяти|объем внутренней памяти|ներքին հիշողություն|interner speicher)',unit:'(?:MB|GB|МБ|ГБ|ՄԲ|ԳԲ)',canonical:'reported_unit',range:[0.001,1000000000]}
];
const fieldIds=new Set(fields.map(f=>f.id));
function validateModel(model){
 if(typeof model!=='string'||model.length>120||!norm(model))throw Error('Invalid model name');
 return norm(model);
}
function numericValue(raw,unit,field){
 // No thousand separators; decimal commas treated as decimals only.
 if(/[.,]\d{3}$/.test(raw))return null; // Could be a thousands separator: do not guess.
 const n=Number(raw.replace(',','.'));
 const unitNorm=unit.toLowerCase();
 // MB/GB convention is not always explicit in legacy manuals: keep quantities
 // in reported units instead of inferring binary/decimal equivalence.
 const canonical=field.id==='internal_storage'?(['gb','гб','գբ'].includes(unitNorm)?'GB':'MB'):field.canonical;
 if(!Number.isFinite(n)||n<field.range[0]||n>field.range[1])return null;
 return {value:n,unit:canonical};
}
export function extractSpecificationCandidates(hits,model){
 const key=validateModel(model);
 if(!Array.isArray(hits)||hits.length>1000)throw Error('Too many passages');
 const claims=new Map();
 for(const hit of hits){
  if(!hit||typeof hit.text!=='string'||hit.text.length>2400||typeof hit.title!=='string'||typeof hit.source!=='string'||!(/^[a-f0-9]{64}$/.test(hit.documentId))||!Number.isSafeInteger(hit.start)||hit.start<0)continue;
  if(!contains(hit.title+' '+hit.text,key))continue;
  // Reject approximate, comparative, interval and contradictory qualifiers; only entire explicit lines.
  for(const match of hit.text.matchAll(/[^\r\n;]+/gu)){
   const quote=match[0].trim();
   if(!quote||quote.length>300)continue;
   for(const f of fields){
    const pattern=new RegExp('^'+f.label+'\\s*[:=–—-]?\\s*(\\d{1,7}(?:[.,]\\d{1,3})?)\\s*('+f.unit+')\\s*[.]?$','iu');
    const m=quote.match(pattern);if(!m)continue;
    const quantity=numericValue(m[1],m[2],f);if(!quantity)continue;
    const position=hit.start+Array.from(hit.text.slice(0,match.index+match[0].indexOf(quote))).length;
    const id=hash([hit.documentId,f.id,position,quote].join('\0'));
    claims.set(id,{id,model:key,field:f.id,...quantity,quote,source:hit.source,documentId:hit.documentId,title:hit.title,position,locator:hit.locator??null,extractionMethod:hit.extractionMethod??'native',ocrConfidence:hit.ocrConfidence??null,status:'unreviewed_candidate'});
   }
  }
 }
 return [...claims.values()];
}
function originGroups(reviews){
 const parent=new Map();
 function find(x){if(!parent.has(x))parent.set(x,x);if(parent.get(x)!==x)parent.set(x,find(parent.get(x)));return parent.get(x);}
 function join(a,b){a=find(a);b=find(b);if(a!==b)parent.set(b,a);}
 const keys=new Map();
 for(const r of reviews){
  const group=r.independenceGroup;find(group);
  for(const key of ['url:'+r.source,...(r.contentFingerprint?['fingerprint:'+r.contentFingerprint]:[])]){
   if(keys.has(key))join(group,keys.get(key));else keys.set(key,group);
  }
 }
 return find;
}
const valueKey=c=>JSON.stringify([c.value,c.unit]);
export function compareSpecificationEvidence(claims,{model,reviews=[]}={}){
 const key=validateModel(model);
 if(!Array.isArray(claims)||claims.length>5000||!Array.isArray(reviews)||reviews.length>100)throw Error('Invalid evidence input');
 // The review registry is supplied by an authorized operator, never inferred from hosts or search results.
 const reviewed=reviews.filter(r=>r&&r.identityConfirmed===true&&r.independenceConfirmed===true&&r.model&&norm(r.model)===key&&typeof r.documentId==='string'&&typeof r.source==='string'&&typeof r.independenceGroup==='string'&&r.independenceGroup.trim()&&r.independenceGroup.length<=120);
 const counts=new Map();for(const r of reviewed)counts.set(r.documentId,(counts.get(r.documentId)||0)+1);
 // Ambiguous duplicate review records cannot cast a vote.
 const valid=reviewed.filter(r=>counts.get(r.documentId)===1);
 const byDoc=new Map(valid.map(r=>[r.documentId,r])), groupOf=originGroups(valid);
 const groups=new Map(),unreviewed=[],eligible=[];
 for(const c of claims){
  if(c.model!==key||!fieldIds.has(c.field)||!Number.isFinite(c.value)||typeof c.unit!=='string')continue;
  const r=byDoc.get(c.documentId);
  if(!r||r.source!==c.source||(c.extractionMethod==='ocr'&&!(Array.isArray(r.confirmedOcrClaims)&&r.confirmedOcrClaims.includes(c.id)))){
   unreviewed.push(c);continue;
  }
  const group=groupOf(r.independenceGroup),entry={...c,independenceGroup:group,status:'reviewed_candidate'};
  eligible.push(entry);
  if(!groups.has(group))groups.set(group,new Map());
  const map=groups.get(group);
  if(!map.has(c.field))map.set(c.field,new Map());
  const values=map.get(c.field),v=valueKey(c);
  if(!values.has(v))values.set(v,[]);
  values.get(v).push(entry);
 }
 const comparisons=[],qualifying=new Map(),allGroups=[...groups];
 for(let i=0;i<allGroups.length;i++)for(let j=i+1;j<allGroups.length;j++){
  const [a,af]=allGroups[i],[b,bf]=allGroups[j],common=[...af.keys()].filter(k=>bf.has(k));
  const matching=common.filter(k=>af.get(k).size===1&&bf.get(k).size===1&&[...af.get(k).keys()][0]===[...bf.get(k).keys()][0]);
  const agreement=common.length?matching.length/common.length:0,qualifies=common.length>=3&&agreement>=0.7;
  comparisons.push({groups:[a,b],comparable:common.length,matching:matching.length,agreement,qualifies});
  if(qualifies)for(const k of matching){
   const v=[...af.get(k).keys()][0];
   if(!qualifying.has(k))qualifying.set(k,new Set());
   qualifying.get(k).add(v);
  }
 }
 const facts={},conflicts=[];
 for(const field of fieldIds){
  const entries=eligible.filter(c=>c.field===field), values=new Set(entries.map(valueKey));
  if(values.size>1){conflicts.push({field,reason:'reviewed_sources_disagree',alternatives:entries});continue;}
  const value=[...values][0];
  if(!value||!qualifying.get(field)?.has(value))continue;
  const pending=unreviewed.filter(c=>c.field===field&&valueKey(c)!==value);
  // Do not silently suppress unresolved differing claims, even when reviewed sources agree.
  if(pending.length){conflicts.push({field,reason:'unreviewed_conflicting_claim',alternatives:[...entries,...pending]});continue;}
  facts[field]={value:entries[0].value,unit:entries[0].unit,evidence:entries};
 }
 const observedDifferences=[];
 for(const field of fieldIds){
  const alternatives=[...eligible,...unreviewed].filter(c=>c.field===field);
  if(new Set(alternatives.map(valueKey)).size>1)observedDifferences.push({field,alternatives,status:'disagreement_requires_review'});
 }
 return {model:key,status:Object.keys(facts).length?'review_candidate':'insufficient_evidence',threshold:{minimumCommonFields:3,agreement:0.7},reviewedGroups:groups.size,comparisons,facts,conflicts,observedDifferences,unreviewed,eligibleCount:eligible.length,publicationAllowed:false};
}
export async function researchSpecificationReport(store,model,{reviews=[],limitPerField=30}={}){
 const key=validateModel(model);
 if(!Array.isArray(reviews)||reviews.length>100)throw Error('Invalid source reviews');
 if(!Number.isInteger(limitPerField)||limitPerField<1||limitPerField>100)throw Error('Invalid evidence search limit');
 const hits=new Map();
 for(const field of fields){
  const query=key+' '+field.query;
  for(const hit of await semanticSearch((q,n)=>store.search(q,n),query,{limit:limitPerField})){
   hits.set(hit.documentId+':'+hit.start,hit);
  }
 }
 const candidates=extractSpecificationCandidates([...hits.values()],model);
 // Independently derive document fingerprints from indexed text, not from reviewer labels.
 const fingerprints=new Map();
 const enriched=await Promise.all(reviews.map(async r=>{
  if(!r||typeof r.documentId!=='string'||!(/^[a-f0-9]{64}$/.test(r.documentId)))return r;
  if(!fingerprints.has(r.documentId)){
   const exported=await store.exportDocument(r.documentId);
   fingerprints.set(r.documentId,exported?{source:exported.document.source,contentFingerprint:hash(JSON.stringify(exported.chunks.map(c=>c.body)))}:null);
  }
  const local=fingerprints.get(r.documentId);
  return local?.source===r.source?{...r,contentFingerprint:local.contentFingerprint}:{...r,identityConfirmed:false};
 }));
 return {...compareSpecificationEvidence(candidates,{model,reviews:enriched}),retrieval:{passages:hits.size,candidates:candidates.length,limitPerField,exhaustive:false}};
}
