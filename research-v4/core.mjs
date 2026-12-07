// Isolated research core. No database writes or network calls.
export function buildQueries(brand, model) {
  const name = [brand, model].map(x => String(x).trim()).join(' ');
  return [...new Set(['specifications','service manual','Bedienungsanleitung technische Daten','характеристики инструкция','fiche technique','技术参数','서비스 매뉴얼','FCC certification','firmware'].map(s => '"'+name.replace(/"/g,'')+'" '+s))];
}
// Evidence must be normalized and identity independently reviewed upstream.
export function verifyEvidence(sources) {
  const valid = sources.filter(s => s.identityConfirmed === true && s.independenceGroup && s.url && s.facts);
  const pairs = [];
  for (let i=0;i<valid.length;i++) for(let j=i+1;j<valid.length;j++){
    const a=valid[i], b=valid[j];
    if(a.independenceGroup===b.independenceGroup) continue;
    const keys=Object.keys(a.facts).filter(k=>Object.hasOwn(b.facts,k)&&a.facts[k]!=null&&b.facts[k]!=null);
    const matches=keys.filter(k=>JSON.stringify(a.facts[k])===JSON.stringify(b.facts[k]));
    if(keys.length>=3 && matches.length/keys.length>=0.7) pairs.push({a,b,keys,matches});
  }
  const facts={}, provenance={};
  for(const p of pairs) for(const k of p.matches){
    const value=p.a.facts[k];
    if(valid.some(s=>Object.hasOwn(s.facts,k)&&s.facts[k]!=null&&JSON.stringify(s.facts[k])!==JSON.stringify(value))) continue;
    facts[k]=value;
    provenance[k]=[...new Set([...(provenance[k]||[]),p.a.url,p.b.url])];
  }
  return {status:Object.keys(facts).length?'review_candidate':'insufficient_evidence',facts,provenance,comparisons:pairs.map(p=>({sources:[p.a.url,p.b.url],comparable:p.keys.length,agreement:p.matches.length/p.keys.length}))};
}
