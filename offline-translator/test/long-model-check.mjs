import { env,pipeline } from '@huggingface/transformers';
import { planDocument,translateDocument } from '../web/document.mjs';
import { inferPart } from '../web/model-run.mjs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
env.allowRemoteModels=false;env.allowLocalModels=true;env.useFSCache=false;
env.localModelPath=resolve('web/models')+'/';
globalThis.fetch=()=>{throw Error('Network attempted by local ONNX test');};
const p=await pipeline('translation','nllb',{device:'cpu',dtype:'q8'});
try {
 const text='  Сохраните файл, прежде чем выключать телефон.\n\nУтром я купил две книги и вернулся домой.\n\n\nОткройте страницу 12 и прочитайте первую главу.';
 const r=await translateDocument(planDocument(text),chunk=>inferPart(p,chunk,'rus_Cyrl','eng_Latn'));
 assert(r.text.startsWith('  '));
 assert.deepEqual(r.text.match(/\n+/g),['\n\n','\n\n\n']);assert.equal(r.done,3);
 assert.match(r.text,/save.+file/i);assert.match(r.text,/two books/i);assert.match(r.text,/12/);
 console.log(r.text);console.log('PASS: same segmentation and inference, three paragraphs and number 12, no network.');
}finally{await p.dispose();}
