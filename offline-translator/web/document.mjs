export const MAX_LENGTH = 16000;
const MAX_PART = 360;
export function planDocument(text) {
  if (!text.trim()) throw Error('Введи текст.');
  if (text.length > MAX_LENGTH) throw Error('Раздели текст: предел 16 000 символов. Исходник сохранён полностью.');
  const pieces = [];
  // Keep physical line breaks, indentation and blank lines exactly as entered.
  for (const line of text.split(/(\r\n|\n|\r)/u)) {
    if (!line) continue;
    if (!line.trim()) { pieces.push({ text:line, translate:false }); continue; }
    const symbols = Array.from(line);
    let start = 0;
    while (start < symbols.length) {
      if (/\s/u.test(symbols[start])) {
        let next = start+1;
        while (next < symbols.length && /\s/u.test(symbols[next])) next++;
        pieces.push({ text:symbols.slice(start,next).join(''), translate:false });
        start=next;
        continue;
      }
      let end=Math.min(start+MAX_PART,symbols.length);
      if (end < symbols.length) {
        let sentence=-1, word=-1;
        for(let i=end;i>start;i--){
          const gap=/\s/u.test(symbols[i]);
          if(gap && word<0)word=i;
          if(gap && i-start>=100 && /[.!?։！？]/u.test(symbols[i-1])) {
            sentence=i;break;
          }
        }
        if(sentence>0 || word>0)end=sentence>0?sentence:word;
        else throw Error('Одно слово длиннее 360 знаков. Раздели его перед переводом.');
      }
      while (end > start && /\s/u.test(symbols[end-1])) end--;
      pieces.push({text:symbols.slice(start,end).join(''), translate:true});
      start=end;
    }
  }
  return pieces;
}
export async function translateDocument(pieces, infer, {signal,progress=()=>{}}={}){
  let out='',done=0,separator='';
  const total=pieces.filter(p=>p.translate).length;
  for (const p of pieces) {
    if (signal?.aborted) return {text:out,done,total,stopped:true};
    if (!p.translate) {separator+=p.text;continue;}
    progress(done,total);
    const value=await infer(p.text);
    if (signal?.aborted) return {text:out,done,total,stopped:true};
    if (typeof value!=='string'||!value.trim()) throw Error('Модель не вернула перевод одной из частей.');
    out+=separator+value.trim();separator='';done++;
  }
  progress(done,total);
  return {text:out+separator,done,total,stopped:false};
}
