import { env, pipeline } from './runtime/transformers.mjs';
import { planDocument, translateDocument } from './document.mjs';
import { inferPart } from './model-run.mjs';
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/models/';
env.useBrowserCache = false;
env.backends.onnx.wasm.wasmPaths = '/runtime/';
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
const codes={en:'eng_Latn',ru:'rus_Cyrl',hy:'hye_Armn'};
let translator;
export async function translateText(text, from, to, status=()=>{}, signal){
  if(!Object.hasOwn(codes,from)||!Object.hasOwn(codes,to))throw Error('Выбери язык.');
  const parts=planDocument(text);
  const total=parts.filter(x=>x.translate).length;
  if(from===to)return {text,done:total,total,stopped:false};
  if(signal?.aborted)return {text:'',done:0,total,stopped:true};
  if(!translator){
    status('Загружаю модель с устройства…');
    translator=pipeline('translation','nllb',{device:'wasm',dtype:'q8'});
    translator.catch(()=>{translator=undefined;});
  }
  const run=await translator;
  return translateDocument(parts,chunk=>inferPart(run,chunk,codes[from],codes[to]),
    {signal,progress:(done,total)=>status('Перевожу: '+done+' из '+total+' частей.')});
}
