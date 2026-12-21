import { translateText,needsModel } from './engine.mjs';
import { dictionaryText } from './lexicon.mjs';
import { MAX_LENGTH } from './document.mjs';
import { initialText,guessLanguage } from './initial.mjs';
const el=id=>document.getElementById(id);
function show(s){el('status').textContent=s;}
let cancel;
const history=()=>{el('count').textContent=el('input').value.length.toLocaleString('ru')+' / '+MAX_LENGTH.toLocaleString('ru')+' знаков';};
async function run(fn,model){
 const keys=['translate','dictionary','input','from','to'];
 for(const k of keys)el(k).disabled=true;
 el('output').value='';
 cancel=model?new AbortController():null;
 el('stop').hidden=!model;
 el('stop').disabled=false;
 try{
   if(model){
      if(el('input').value.length>MAX_LENGTH)throw Error('Раздели текст: предел 16 000 символов. Исходник сохранён полностью.');
      const input=el('input').value,from=el('from').value,to=el('to').value;
      if(needsModel(input,from,to)){
         const r=await fetch('/models-ready',{cache:'no-store'});
         if(!(await r.json()).ready)throw Error('Сначала добавь оба файла модели на устройстве.');
      }
      const result=await fn(input,from,to,show,cancel.signal);
      el('output').value=result.text;
      show(result.stopped?'Остановлено · переведено '+result.done+' из '+result.total+' частей.':
         result.reviewed>0&&result.reviewed===result.done?'Готово · проверенные фразы, без загрузки модели.':
         'Готово · обработано частей: '+result.done+'. Перевод выполнен на устройстве.');
   }else{
      el('output').value=await fn(el('input').value,el('from').value,el('to').value);
      show('Готово · локальный словарь.');
   }
 }catch(e){
   show(e instanceof Error&&/^(Выбери|Введи|Раздели|Одно|Модель|Сначала|Для словаря|Словарь)/u.test(e.message)?
      e.message:'Не удалось выполнить запрос. Проверь наличие модели и свободную память.');
   console.error(e);
 }finally{
   for(const k of keys)el(k).disabled=false;
   el('stop').hidden=true;cancel=null;
 }
}
el('stop').addEventListener('click',()=>{
 if(cancel){cancel.abort();el('stop').disabled=true;show('Останавливаю после текущей части…');}
});
el('input').addEventListener('input',history);
el('translate').addEventListener('click',()=>run(translateText,true));
el('dictionary').addEventListener('click',()=>run(dictionaryText,false));
history();

initialText().then(data=>{
 if(!data || el('input').value || cancel)return;
 el('input').value=data.text;
 el('context').textContent=data.location;
 const lang=guessLanguage(data.text);
 if(lang){
   el('from').value=lang;
   if(el('to').value===lang)el('to').value=lang==='hy'?'ru':'hy';
 }
 history();
});
