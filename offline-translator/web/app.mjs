import { translateText } from './engine.mjs';
import { dictionaryText } from './lexicon.mjs';
const el=id=>document.getElementById(id);
function show(s){el('status').textContent=s;}
async function run(fn, model){
 const a=el('translate'),b=el('dictionary');
 a.disabled=b.disabled=true;
 el('output').value='';
 try{
   if(model){const r=await fetch('/models-ready',{cache:'no-store'});if(!(await r.json()).ready)throw Error('Сначала добавь оба файла модели на устройстве.');}
   el('output').value=await fn(el('input').value,el('from').value,el('to').value,show);
   show(model?'Готово · перевод выполнен на устройстве.':'Готово · локальный словарь.');
 }catch(e){
   show(e instanceof Error&&/^(Выбери|Введи|Раздели|Одно|Модель|Сначала|Для словаря|Словарь)/u.test(e.message)?
      e.message:'Не удалось выполнить запрос. Проверь наличие модели и свободную память.');
   console.error(e);
 }finally{a.disabled=b.disabled=false;}
}
el('translate').addEventListener('click',()=>run(translateText,true));
el('dictionary').addEventListener('click',()=>run(dictionaryText,false));
