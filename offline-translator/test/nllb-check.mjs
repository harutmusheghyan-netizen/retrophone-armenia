import { env,pipeline } from '@huggingface/transformers';
import { resolve } from 'node:path';
env.allowRemoteModels=false;env.allowLocalModels=true;env.useFSCache=false;
env.localModelPath=resolve('web/models')+'/';
globalThis.fetch=()=>{throw Error('Network attempted by local ONNX test');};
const p=await pipeline('translation','nllb',{device:'cpu',dtype:'q8'});
const cases=[
['ru','hy','Мы открыли книгу на странице 12. Потом прочитали первую главу.'],
['hy','ru','Ես այսօր երկու գիրք գնեցի։ Վաղը դրանք կտամ ընկերոջս։'],
['en','hy','Close the book and turn off the light before leaving.'],
['hy','en','Խնդրում եմ բացել պատուհանը։ Սենյակում շատ շոգ է։'],
['ru','en','Сохраните файл, прежде чем выключать телефон.'],
['en','ru','I left my notebook on the table and returned home.']
];
for(const [src_lang,tgt_lang,text] of cases){
 const code={en:'eng_Latn',ru:'rus_Cyrl',hy:'hye_Armn'}; const rr=await p(text,{src_lang:code[src_lang],tgt_lang:code[tgt_lang],max_new_tokens:150,num_beams:2});
 const t=rr[0].translation_text;
 if(!t || t===text) throw Error('No translated output: '+src_lang+' '+tgt_lang);
 console.log(src_lang+'→'+tgt_lang+' '+t);
}
await p.dispose();
