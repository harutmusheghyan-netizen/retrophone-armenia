import { env, pipeline } from './runtime/transformers.mjs';
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/models/';
env.useBrowserCache = false;
env.backends.onnx.wasm.wasmPaths = '/runtime/';
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
const langs = new Set(['en', 'ru', 'hy']);
const codes={en:'eng_Latn',ru:'rus_Cyrl',hy:'hye_Armn'};
let translator;
export async function translateText(text, from, to, status=()=>{}) {
  if (!langs.has(from) || !langs.has(to)) throw Error('Выбери язык.');
  if (!text.trim()) throw Error('Введи текст.');
  if (text.length > 4500) throw Error('Раздели текст: до 4500 символов за раз.');
  if (from === to) return text;
  if (!translator) {
    status('Загружаю модель с устройства…');
    translator = pipeline('translation', 'nllb', { device:'wasm', dtype:'q8' });
    translator.catch(() => { translator = undefined; });
  }
  const run = await translator;
  const out = [];
  const blocks = text.trim().split(/\n\s*\n/u);
  for (const block of blocks) {
    const sentences = block.match(/[^.!?։！？]+[.!?։！？]*|[.!?։！？]+/gu) || [];
    const chunks=[];
    let current='';
    for (const sentence of sentences) {
      if (sentence.length > 850) throw Error('Одно предложение слишком длинное. Раздели его на части.');
      if (current && current.length + sentence.length > 425) { chunks.push(current.trim()); current=''; }
      current += sentence;
    }
    if(current.trim()) chunks.push(current.trim());
    let translations=[];
    for (const chunk of chunks) {
      status('Перевожу на устройстве…');
      const opts = {src_lang:codes[from],tgt_lang:codes[to], max_new_tokens:256, num_beams:1};
      const r = await run(chunk,opts);
      const t = r?.[0]?.translation_text?.trim();
      if(!t) throw Error('Модель не вернула перевод.');
      translations.push(t);
    }
    out.push(translations.join(' '));
  }
  return out.join('\n\n');
}
