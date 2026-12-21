let loaded;
const key=s=>s.normalize('NFC').toLowerCase().trim().replace(/\u0301/g,'').replace(/\s+/g,' ');
async function index(language) {
  const r=await fetch('/lexicon/lexicon-'+language+'.tsv.gz');
  if(!r.ok)throw Error('Словарь недоступен.');
  const decompressed=r.body.pipeThrough(new DecompressionStream('gzip'));
  const data=await new Response(decompressed).text();
  const direct=new Map(), reverse=new Map();
  for(const line of data.split('\n')){
    const [word,...senses]=line.split('\t');
    if(!word||!senses.length)continue;
    direct.set(key(word),senses);
    for(const sense of senses)for(const v of sense.split(', ')){
      const english=key(v);
      if(!/^[a-z][a-z'-]*( [a-z][a-z'-]*){0,2}$/.test(english)||english.length<3)continue;
      if(!reverse.has(english))reverse.set(english,[]);
      const variants=reverse.get(english);
      if(variants.length<6&&!variants.includes(word)) variants.push(word);
    }
  }
  return {direct,reverse};
}
function oneEdit(a,b){
 if(a===b||Math.abs(a.length-b.length)>1)return false;
 if(a.length>b.length)return oneEdit(b,a);
 let i=0;while(i<a.length&&a[i]===b[i])i++;
 if(a.length<b.length)return a.slice(i)===b.slice(i+1);
 return a.slice(i+1)===b.slice(i+1)||
   (i+1<a.length&&a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
}
export async function dictionaryText(raw,from,to){
 const w=key(raw);
 if(w.length<2||w.length>45||w.split(' ').length>3)throw Error('Для словаря введи одно слово или короткий термин.');
 loaded??=Promise.all([index('ru'),index('hy')]).catch(e=>{loaded=undefined;throw e;});
 const [ru,hy]=await loaded, by={ru,hy};
 const source=by[from], target=by[to];
 let found=[];
 if(from==='en'&&target)found=target.reverse.get(w)||[];
 else if(source){
   const bases=source.direct.get(w)||[];
   if(to==='en')found=bases;
   else if(target&&source!==target)found=[...new Set(bases.flatMap(s=>s.split(', ')).flatMap(s=>target.reverse.get(key(s))||[]))].slice(0,6);
 }
 if(found.length)return (from!=='en'&&to!=='en'?'Варианты через английский:\n':'Словарные значения:\n')+found.map(x=>'• '+x).join('\n');
 const all=source?source.direct.keys():[...ru.reverse.keys(),...hy.reverse.keys()];
 if(source?.direct.has(w)||(!source&&(ru.reverse.has(w)||hy.reverse.has(w))))return 'Написание есть в словаре, но для выбранного языка нет короткого словарного соответствия.';
 const suggestions=[];
 if(w.length>=4&&!w.includes(' '))for(const n of all)if(!n.includes(' ')&&oneEdit(w,n)&&!suggestions.includes(n)){
    suggestions.push(n);if(suggestions.length>=8)break;
 }
 return suggestions.length?'Возможные написания:\n• '+suggestions.join('\n• '):'В словаре нет совпадения. Это не обязательно ошибка.';
}
