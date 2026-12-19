import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {indexDocument,searchIndex} from './document-index.mjs';
import {openLibraryStore} from './local-library-store.mjs';
import {extractSpecificationCandidates,compareSpecificationEvidence,researchSpecificationReport} from './evidence-report.mjs';
const model='Nokia 3310'; // Fictional test specifications; not factual product data.
function makeDoc(name,text,{title=model+' test fixture',ocr=false}={}){
 return indexDocument({source:'https://'+name+'.example/test.pdf',title,format:'pdf',sections:[{text,locator:{type:'page',number:4},...(ocr?{extractionMethod:'ocr',ocrConfidence:98,ocrLanguages:'eng'}:{})}]});
}
const a=makeDoc('a','Battery capacity: 123 mAh\nBattery voltage: 3.6 V\nWeight: 101 g\nDisplay diagonal: 1.2 in');
const b=makeDoc('b','Ёмкость аккумулятора: 123 мАч\nНапряжение аккумулятора: 3,6 В\nВес: 101 г\nДиагональ экрана: 1,3 дюйма');
const mirror=makeDoc('mirror',a.chunks[0].text);
const c=makeDoc('c','Battery capacity: 999 mAh');
const review=(doc,group)=>({documentId:doc.id,source:doc.source,model,identityConfirmed:true,independenceConfirmed:true,independenceGroup:group});
const candidates=docs=>extractSpecificationCandidates(docs.flatMap(d=>searchIndex([d],d.chunks[0].text)),model);
test('extracts labelled multilingual quantities without guessing ranges, negation or units',()=>{
 const d=makeDoc('ar','մարտկոցի տարողություն: 123 մԱժ\nմարտկոցի լարում: 3,6 Վ\nքաշ: 101 գ\nWeight: 100–110 g\nWeight: approx 100 g\nWeight: not 100 g\nBattery capacity: 1.2 Ah\nThe weight is 123 g\nInternal storage: 2 GB');
 const claims=candidates([d]);
 assert.deepEqual(claims.map(x=>[x.field,x.value,x.unit]),[['battery_capacity_mah',123,'mAh'],['battery_voltage_v',3.6,'V'],['weight_g',101,'g'],['internal_storage',2,'GB']]);
 assert.ok(claims.every(c=>c.locator.number===4&&c.status==='unreviewed_candidate'&&c.quote));
 assert.deepEqual(candidates([makeDoc('wrong','Weight: 101 g',{title:'Nokia 3330'})]),[]);
});
test('accepts only matching fields at 75% and blocks contradictory fields',()=>{
 const r=compareSpecificationEvidence(candidates([a,b]),{model,reviews:[review(a,'maker'),review(b,'museum')]});
 assert.equal(r.status,'review_candidate');assert.equal(r.comparisons[0].agreement,.75);
 assert.deepEqual(Object.keys(r.facts),['battery_capacity_mah','battery_voltage_v','weight_g']);
 assert.equal(r.facts.battery_capacity_mah.evidence.length,2);
 assert.equal(r.conflicts[0].field,'display_diagonal_in');
 assert.equal(r.publicationAllowed,false);
});
test('same origin, below threshold, and missing review cannot approve',()=>{
 const claims=candidates([a,b]);
 assert.equal(compareSpecificationEvidence(claims,{model,reviews:[review(a,'same'),review(b,'same')]}).status,'insufficient_evidence');
 assert.equal(compareSpecificationEvidence(claims,{model}).status,'insufficient_evidence');
 assert.equal(compareSpecificationEvidence(claims,{model}).observedDifferences[0].field,'display_diagonal_in');
 const two=claims.filter(x=>['battery_capacity_mah','weight_g'].includes(x.field));
 assert.equal(compareSpecificationEvidence(two,{model,reviews:[review(a,'one'),review(b,'two')]}).status,'insufficient_evidence');
 const x=makeDoc('x','Battery capacity: 123 mAh\nBattery voltage: 3.6 V\nWeight: 999 g\nDisplay diagonal: 9 in');
 const low=compareSpecificationEvidence(candidates([a,x]),{model,reviews:[review(a,'one'),review(x,'two')]});
 assert.equal(low.comparisons[0].agreement,.5);assert.equal(low.status,'insufficient_evidence');
});
test('third-source conflict, including unreviewed conflicting claim, blocks only disputed fact',()=>{
 const claims=candidates([a,b,c]),base=[review(a,'one'),review(b,'two')];
 for(const reviews of [base,[...base,review(c,'three')]]){
  const r=compareSpecificationEvidence(claims,{model,reviews});
  assert.ok(!r.facts.battery_capacity_mah);
  assert.ok(r.facts.weight_g);
  assert.ok(r.conflicts.some(x=>x.field==='battery_capacity_mah'));
 }
});
test('OCR confidence alone does not authorize a fact; exact claim review required',()=>{
 const scanned=makeDoc('ocr',b.chunks[0].text,{ocr:true});
 const claims=candidates([a,scanned]);
 const reviews=[review(a,'one'),review(scanned,'two')];
 assert.equal(compareSpecificationEvidence(claims,{model,reviews}).status,'insufficient_evidence');
 reviews[1].confirmedOcrClaims=claims.filter(c=>c.documentId===scanned.id).map(c=>c.id);
 assert.equal(compareSpecificationEvidence(claims,{model,reviews}).status,'review_candidate');
});
test('SQLite retrieval derives fingerprint and merges mirrored sources',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'evidence-')),store=openLibraryStore(join(dir,'lib.sqlite'));
 try{
  for(const d of [a,b,mirror])store.saveDocument(d);
  const r=await researchSpecificationReport(store,model,{reviews:[review(a,'one'),review(mirror,'another')]});
  assert.equal(r.status,'insufficient_evidence');
  assert.equal(r.reviewedGroups,1);
  assert.ok(r.retrieval.candidates>=8);
  const good=await researchSpecificationReport(store,model,{reviews:[review(a,'one'),review(b,'two'),review(mirror,'another')]});
  assert.equal(good.status,'review_candidate');
  assert.equal(good.reviewedGroups,2);
  assert.equal(good.facts.weight_g.evidence.length,3);
  assert.equal(good.retrieval.exhaustive,false);
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});
test('ambiguous thousands separator is never silently interpreted',()=>{
 const d=makeDoc('ambiguous','Battery capacity: 1,200 mAh\nWeight: 1.001 g');
 assert.equal(candidates([d]).length,0);
});
test('MCP report accepts no caller-supplied review overrides',async()=>{
 const {createStoredLibraryEvidenceReportHandler}=await import('./mcp-library.mjs');
 const dir=await mkdtemp(join(tmpdir(),'evidence-mcp-')),store=openLibraryStore(join(dir,'lib.sqlite'));
 try{
  store.saveDocument(a);store.saveDocument(b);
  const noReviews=createStoredLibraryEvidenceReportHandler(store);
  const r=JSON.parse((await noReviews({model})).content[0].text);
  assert.equal(r.status,'insufficient_evidence');assert.ok(r.unreviewed.length>0);
  await assert.rejects(noReviews({model,reviews:[review(a,'one'),review(b,'two')]}),/Invalid/);
  const reviewed=createStoredLibraryEvidenceReportHandler(store,async()=>[review(a,'one'),review(b,'two')]);
  const good=JSON.parse((await reviewed({model})).content[0].text);
  assert.equal(good.status,'review_candidate');assert.equal(good.publicationAllowed,false);
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});
