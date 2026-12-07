import test from 'node:test';
import assert from 'node:assert/strict';
import {indexDocument,searchIndex} from './document-index.mjs';
import {ingestApprovedText} from './library-indexer.mjs';
test('multilingual retrieval preserves provenance',()=>{const d=indexDocument({source:'https://example.org/manual',text:'Siemens AX72 аккумулятор մարտկոց',title:'Manual'});assert.equal(searchIndex([d],'АККУМУЛЯТОР')[0].source,d.source);assert.equal(searchIndex([d],'մարտկոց').length,1);});
test('deterministic document identity',()=>{const x={source:'https://example.org/a',text:'manual'};assert.equal(indexDocument(x).id,indexDocument(x).id);});
test('unapproved documents never reach reader',async()=>{let called=false;const r=await ingestApprovedText([{id:'a',name:'a.txt'}],{reader:async()=>{called=true;}});assert.equal(called,false);assert.equal(r.errors.length,1);});
test('approved documents indexed and deduplicated',async()=>{const item={id:'a',name:'a.txt',approved:true};const r=await ingestApprovedText([item,item],{reader:async()=>({source:'https://example.org/a',text:'Nokia 3310'})});assert.equal(r.documents.length,1);assert.equal(searchIndex(r.documents,'3310').length,1);});
