import assert from 'node:assert/strict';
import {planDocument, translateDocument, MAX_LENGTH} from '../web/document.mjs';
const examples=[
 '  Первая строка.\r\n  Вторая строка.\n\n\nԵրրորդ տողը։\rLast line. ',
 ('Пример без точки с числами 125 и 6600 ').repeat(250),
 ('Հայերեն նախադասություն։ ' + 'short 🧪 example. ').repeat(145)
];
for(const text of examples){
 const pieces=planDocument(text);
 assert.equal(pieces.map(p=>p.text).join(''),text);
 assert(pieces.filter(p=>p.translate).every(p=>Array.from(p.text).length<=360&&!/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/u.test(p.text)));
 const a=await translateDocument(pieces,async value=>value);
 assert.equal(a.text,text);assert.equal(a.done,a.total);assert(!a.stopped);
}
assert.throws(()=>planDocument('а'.repeat(MAX_LENGTH+1)),/16 000/);
assert.throws(()=>planDocument('x'.repeat(420)),/слово/);
const controller=new AbortController();
const result=await translateDocument(planDocument('First line.\n\nSecond line.\nThird line.'),async v=>{
 if(v.startsWith('Second'))controller.abort();
 return v.toUpperCase();
},{signal:controller.signal});
assert.deepEqual(result,{text:'FIRST LINE.',done:1,total:3,stopped:true});
await assert.rejects(()=>translateDocument(planDocument('One.\nTwo.'),async()=>''),/не вернула/);
console.log('PASS: all source characters, paragraphs, long sentences, Unicode, model error and partial cancellation.');
