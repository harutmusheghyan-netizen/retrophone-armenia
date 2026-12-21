import {env,pipeline} from '@huggingface/transformers';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {reviewedPhrase} from '../web/phrases.mjs';
import {inferPart} from '../web/model-run.mjs';
env.allowRemoteModels=false;env.allowLocalModels=true;env.useFSCache=false;
env.localModelPath=resolve('web/models')+'/';
globalThis.fetch=()=>{throw Error('Outbound network is forbidden');};
const a=await pipeline('translation','nllb',{device:'cpu',dtype:'q8'});
try{
 const source='Բարև ձեզ  հարգելիս կխնդրեմ ասեք ժամը քանիսն է';
 const old=await inferPart(a,source,'hye_Armn','rus_Cyrl');
 const fix=reviewedPhrase(source,'hy','ru');
 assert.equal(fix,'Здравствуйте! Скажите, пожалуйста, который час?');
 const other='Խնդրում եմ բացել պատուհանը։ Սենյակում շատ շոգ է։';
 assert.equal(reviewedPhrase(other,'hy','ru'),null);
 const general=await inferPart(a,other,'hye_Armn','rus_Cyrl');
 assert(/откр(?:ойте|ывайте) окно/iu.test(general)&&/жарк/iu.test(general),general);
 console.log('Before: '+old+'\nAfter: '+fix+'\nOther, same neural path: '+general);
 console.log('PASS with outbound network disabled.');
}finally{await a.dispose();}
