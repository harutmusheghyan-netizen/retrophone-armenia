// Deterministic concept-aware retrieval, no model download, no network, no paid APIs.
import {tokenizeTerms,searchIndex} from './document-index.mjs';
import {concepts} from './concepts.mjs';
const normalize=s=>tokenizeTerms(s).join(' ');
const phrase=(body,needle)=>(' '+body+' ').includes(' '+needle+' ');
const STOP=new Set('the a an of in for to with what how is are and or about on find me show у в на из для и или как какой какая какие мне найди покажи что это о по с об մասին և կամ ինչ ինչպես գտիր ցույց տուր'.split(' '));
const catalog=concepts.map(group=>({id:group.id,aliases:[...new Set(group.aliases.map(normalize))].sort((a,b)=>b.length-a.length)}));
function planQuery(query){
 if(typeof query!=='string'||!query.trim()||query.length>500)throw Error('Invalid semantic query');
 const normalized=normalize(query),terms=[...new Set(tokenizeTerms(query).filter(t=>!STOP.has(t)))];
 if(terms.length>100)throw Error('Too many search terms');
 const matched=catalog.flatMap(c=>{
  const found=c.aliases.filter(a=>phrase(normalized,a));
  return found.length?[{...c,queryAliases:found}]:[];
 });
 if(matched.length>8)throw Error('Too many concepts; narrow search query');
 const covered=new Set(matched.flatMap(c=>c.queryAliases.flatMap(tokenizeTerms)));
 const remaining=terms.filter(t=>!covered.has(t));
 // Conservative model/number guard: never expand or substitute identifiers.
 const identifiers=terms.filter(t=>/^\d{3,}$/.test(t)||(/\p{L}/u.test(t)&&/\p{N}/u.test(t)));
 return {terms,matched,remaining,identifiers};
}
function candidateKey(c){return c.documentId+':'+c.start;}
// Ignore publishing-workstation paths in copyright imprints for ranking only.
const rankingText=s=>s.replace(/^([ \t]*©[^\r\n]*?,[ \t]+)[a-z]:\\[^\r\n]*\.(?:fm|qxd|book|indd)[ \t]*$/gim,'$1');
function rank(c,plan){
 const normalized=normalize(c.title+' '+rankingText(c.text)),words=new Set(tokenizeTerms(normalized));
 if(plan.identifiers.some(id=>!words.has(id)))return null;
 const matched=plan.matched.flatMap(group=>{
  const aliases=group.aliases.filter(a=>phrase(normalized,a));
  return aliases.length?[{concept:group.id,queryAliases:group.queryAliases,matchedAliases:aliases}]:[];
 });
 // A model name alone is not an answer to a concept query.
 if(plan.matched.length&&!matched.length)return null;
 const literal=plan.terms.filter(t=>words.has(t));
 const extras=plan.remaining.filter(t=>words.has(t));
 const total=plan.remaining.length+plan.matched.length;
 const coverage=total?(extras.length+matched.length)/total:0;
 if(!coverage)return null;
 const literalCoverage=plan.terms.length?literal.length/plan.terms.length:0;
 // Concept coverage dominates. Literal matches break ties; repeated terms do not inflate relevance.
 const relevance=Math.round((0.8*coverage+0.2*literalCoverage)*10000)/10000;
 return {...c,score:relevance,lexicalScore:c.score,matchMethod:matched.length?'concept_hybrid':'lexical',matchedConcepts:matched,matchedTerms:literal,status:'unverified_document_text'};
}
export async function semanticSearch(lookup,query,{limit=20}={}){
 if(typeof lookup!=='function'||!Number.isInteger(limit)||limit<1||limit>100)throw Error('Invalid semantic search options');
 const plan=planQuery(query);
 if(!plan.terms.length)return [];
 const candidates=new Map();
 async function collect(text){
  for(const hit of await lookup(text,100)){
   if(!hit||typeof hit.text!=='string'||typeof hit.documentId!=='string'||!Number.isSafeInteger(hit.start))continue;
   const key=candidateKey(hit);
   if(!candidates.has(key))candidates.set(key,hit);
  }
 }
 await collect(plan.terms.join(' '));
 // One bounded call per concept. Combine fixed identifiers with expansions for candidate recall.
 for(const group of plan.matched){
  const expanded=[...new Set([...plan.identifiers,...group.aliases.flatMap(tokenizeTerms)])].join(' ');
  await collect(expanded.slice(0,500));
 }
 return [...candidates.values()].map(c=>rank(c,plan)).filter(Boolean)
 .sort((a,b)=>b.score-a.score||a.documentId.localeCompare(b.documentId)||a.start-b.start).slice(0,limit);
}
export function searchSemanticIndex(documents,query,options){
 return semanticSearch((q,n)=>searchIndex(documents,q,n),query,options);
}
// Source grouping is not proof of independent evidence: mirrors and copies need human/source review.
export function groupSearchSources(results){
 const groups=new Map();
 for(const r of results){
  const host=new URL(r.source).hostname.toLowerCase().replace(/^www\./,'');
  if(!groups.has(host))groups.set(host,[]);
  groups.get(host).push(r);
 }
 return [...groups].map(([host,excerpts])=>({host,excerpts,independenceStatus:'unverified'}));
}
