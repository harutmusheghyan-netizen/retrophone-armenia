import { env, pipeline } from './runtime/transformers.mjs';
import { planDocument, translateDocument } from './document.mjs';
import { inferPart } from './model-run.mjs';
import { reviewedPhrase } from './phrases.mjs';
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/models/';
env.useBrowserCache = false;
env.backends.onnx.wasm.wasmPaths = '/runtime/';
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
const codes={en:'eng_Latn',ru:'rus_Cyrl',hy:'hye_Armn'};
let translator;
function entries(text){
  return planDocument(text);
}
export function needsModel(text,from,to){
  let parts=entries(text);
  return from!==to&&parts.some(p=>p.translate&&reviewedPhrase(p.text,from,to)===null);
}
export async function translateText(text, from, to, status=()=>{}, signal){
  if(!Object.hasOwn(codes,from)||!Object.hasOwn(codes,to))throw Error('Выбери язык.');
  const parts=entries(text);
  const total=parts.filter(x=>x.translate).length;
  if(from===to)return {text,done:total,total,stopped:false,reviewed:0};
  if(signal?.aborted)return {text:'',done:0,total,stopped:true,reviewed:0};
  let reviewed=0;
  async function translatePart(chunk){
    const known=reviewedPhrase(chunk,from,to);
    if(known!==null){reviewed++;return known;}
    if(!translator){
      status('Загружаю модель с устройства…');
      translator=pipeline('translation','nllb',{device:'wasm',dtype:'q8'});
      translator.catch(()=>{translator=undefined;});
    }
    const run=await translator;
    return inferPart(run,chunk,codes[from],codes[to]);
  }
  const result=await translateDocument(parts,translatePart,
    {signal,progress:(done,total)=>status('Перевожу: '+done+' из '+total+' частей.')});
  return {...result,reviewed:Math.min(reviewed,result.done)};
}
