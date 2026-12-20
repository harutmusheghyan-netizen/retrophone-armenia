// Explicit Preview lookup: a fixed list of providers, one fallback, no background jobs.
import {tokenizeTerms} from './document-index.mjs';
import {discoverInternational} from './international-discovery.mjs';
import {searchOpenWeb} from './web-source-search.mjs';

const wordSet=s=>new Set(s.split(' '));
const profiles=[
 ['science','crossref',wordSet('doi paper papers article study studies journal research статья статьи статью исследование научная журнал գիտական հետազոտություն հոդված ուսումնասիրություն')],
 ['books','openlibrary',wordSet('book books ebook novel isbn книга книги книгу роман издание գրքեր գիրք վեպ')],
 ['archives','loc',wordSet('archive archives photograph museum archival архив архивы музей фотография լուսանկար արխիվ թանգարան')],
 ['technology','wikipedia',wordSet('nokia samsung siemens motorola sony phone manual specification battery телефон инструкция характеристики аккумулятор հեռախոս բնութագիր մարտկոց')]
];
const fillers=wordSet('find search for me what which when where who how was were is the in of about please published released look найди найти покажи где какой какие когда кто как что о об про для дата году вышел вышла выпущен выпуск пожалуйста ինչ երբ որտեղ ով ինչպես գտիր մասին թողարկվել թողարկվեց գիրք որ տարում թվականին թվականի');
const hints={wikipedia:'Wikipedia',crossref:'Crossref',openlibrary:'Open Library',loc:'Library of Congress',smg:'Science Museum Group'};
const allowedLanguages=new Set(['ru','hy','en']);
const langOf=(q,fallback)=>{
 if(/\p{Script=Armenian}/u.test(q))return 'hy';
 if(/\p{Script=Cyrillic}/u.test(q))return 'ru';
 if(/[A-Za-z]/.test(q))return 'en';
 return fallback;
};
function words(s){return s.normalize('NFKC').replace(/[՞՜՛՟]/gu,'').match(/[\p{L}\p{M}\p{N}]+(?:[-’'][\p{L}\p{M}\p{N}]+)*/gu)??[];}
function coreTerms(s,signals){
 return words(s).filter(w=>{const x=w.toLowerCase();return !fillers.has(x)&&!signals?.has(x);}).slice(0,12);
}
function containsTerms(result,query){
 const terms=[...new Set(tokenizeTerms(query))];
 if(!terms.length)return false;
 const field=new Set(tokenizeTerms(result.title+' '+(result.text??'')));
 return terms.filter(t=>field.has(t)).length>=Math.max(1,Math.ceil(terms.length*0.6));
}
export function planAdaptiveSearch(query,{language='ru'}={}){
 if(typeof query!=='string'||query.length>200||!allowedLanguages.has(language))throw Error('Invalid adaptive query');
 const clean=query.trim().replace(/\s+/gu,' ');
 const tokens=tokenizeTerms(clean);if(!tokens.length)throw Error('Invalid adaptive query');
 const profile=profiles.find(([, ,signals])=>tokens.some(w=>signals.has(w)));
 const [intent,provider,signals]=profile??['general','wikipedia'];
 const keepTopic=provider==='wikipedia'?undefined:signals;
 const compact=coreTerms(clean,keepTopic).join(' ')||clean;
 const firstQuery=provider==='wikipedia'?clean:compact;
 const firstLang=langOf(firstQuery,language);
 const fallbackLang=langOf(compact,firstLang);
 let secondary;
 if(provider!=='wikipedia')secondary={provider:'wikipedia',query:compact,language:fallbackLang};
 else if(compact!==firstQuery||fallbackLang!==firstLang)secondary={provider:'wikipedia',query:compact,language:fallbackLang};
 else if(firstLang!=='en')secondary={provider:'wikipedia',query:compact,language:'en'};
 else secondary={provider:intent==='technology'?'smg':'loc',query:compact,language:firstLang};
 return {intent,relevanceQuery:compact,steps:[{provider,query:firstQuery,language:firstLang},secondary]};
}
export async function adaptiveSourceSearch(query,{language='ru',wiki=searchOpenWeb,catalog=discoverInternational}={}){
 const plan=planAdaptiveSearch(query,{language}),attempts=[],errors=[];
 for(const step of plan.steps){
  let candidates=[],unavailable=false;
  try{
   if(step.provider==='wikipedia'){
    const r=await wiki(step.query,{language:step.language});
    candidates=r.results;unavailable=!!r.errors?.length;
   }else{
    const r=await catalog(step.query,{providers:[step.provider],limit:6});
    candidates=r.candidates.map(x=>({kind:'catalog_metadata',provider:step.provider,title:x.title,source:x.url,status:'metadata_only'}));
    unavailable=!!r.errors?.length;
   }
  }catch{unavailable=true;}
  const results=candidates.filter(x=>containsTerms(x,plan.relevanceQuery)).slice(0,5);
  if(unavailable)errors.push({provider:step.provider,name:hints[step.provider]});
  attempts.push({...step,sourceName:hints[step.provider],outcome:results.length?'match':unavailable?'unavailable':'no_match'});
  if(results.length)return {intent:plan.intent,results,attempts,errors};
 }
 return {intent:plan.intent,results:[],attempts,errors};
}
