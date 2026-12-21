import assert from 'node:assert/strict';
import { initialText,guessLanguage } from '../web/initial.mjs';
const original='  Բարի լույս։\n\nԲացեք գիրքը՝ էջ 12։';
const fake=async(path,opts)=>{
 assert.equal(path,'/initial-text');assert.equal(opts.cache,'no-store');
 return {ok:true,json:async()=>({text:original,location:'Раффи · Страница 2'})};
};
assert.deepEqual(await initialText(fake),{text:original,location:'Раффи · Страница 2'});
assert.equal(guessLanguage(original),'hy');
assert.equal(guessLanguage('Закройте книгу.'),'ru');
assert.equal(guessLanguage('Close the book.'),'en');
assert.equal(guessLanguage('1234'),null);
assert.equal(await initialText(async()=>({ok:false})),null);
assert.equal(await initialText(async()=>({ok:true,json:async()=>({text:'x'.repeat(16001)})})),null);
assert.equal(await initialText(async()=>{throw Error('Not available');}),null);
console.log('PASS: local prefill, Armenian/Russian/English source selection, blank entry and limits.');
