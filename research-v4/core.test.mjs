import test from 'node:test';
import assert from 'node:assert/strict';
import {buildQueries,verifyEvidence} from './core.mjs';
const source=(group,facts,identityConfirmed=true)=>({url:'https://'+group+'.example',independenceGroup:group,identityConfirmed,facts});
test('multilingual queries',()=>assert.equal(buildQueries('Siemens','A72').length,9));
test('accept matching facts only',()=>{const r=verifyEvidence([source('a',{a:1,b:2,c:3,d:4}),source('b',{a:1,b:2,c:3,d:5})]);assert.deepEqual(r.facts,{a:1,b:2,c:3});});
test('reject duplicate origin',()=>assert.equal(verifyEvidence([source('a',{a:1,b:2,c:3}),source('a',{a:1,b:2,c:3})]).status,'insufficient_evidence'));
test('reject unresolved identity',()=>assert.equal(verifyEvidence([source('a',{a:1,b:2,c:3}),source('b',{a:1,b:2,c:3},false)]).status,'insufficient_evidence'));
