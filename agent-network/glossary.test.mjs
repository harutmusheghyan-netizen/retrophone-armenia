import test from 'node:test';
import assert from 'node:assert/strict';
import {Glossary} from './glossary.mjs';
const p=role=>({role});
const meanings={ru:'Проверка',hy:'Ստուգում',en:'Review'};
test('new terms require owner approval, unknowns are explicit',()=>{
 const g=new Glossary(),e=g.propose(p('research'),{token:'RP.CHECK',meanings,example:'RP.CHECK'});
 assert.equal(g.decode('RP.CHECK').status,'partial');
 assert.throws(()=>g.review(p('manager'),e.id,{approved:true,rationale:'test'}));
 g.review(p('owner'),e.id,{approved:true,rationale:'test'});
 assert.equal(g.decode('RP.CHECK','hy').parts[0].text,meanings.hy);
 assert.equal(g.decode('RP.CHECK NEW').parts[1].text,null);
});
test('versions preserve history and rejected revisions never override approved ones',()=>{
 const g=new Glossary(),a=g.propose(p('translation'),{token:'RP.CHECK',meanings,example:'RP.CHECK'});
 g.review(p('owner'),a.id,{approved:true,rationale:'test'});
 const b=g.propose(p('research'),{token:'RP.CHECK',meanings:{...meanings,ru:'Другое'},example:'RP.CHECK'});
 assert.equal(b.version,2);
 g.review(p('owner'),b.id,{approved:false,rationale:'test'});
 assert.equal(g.decode('RP.CHECK').parts[0].version,1);
 assert.equal(g.exportOwner(p('owner')).entries.length,2);
 assert.throws(()=>g.exportOwner(p('research')));
});
