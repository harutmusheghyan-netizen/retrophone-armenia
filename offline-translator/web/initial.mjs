import { MAX_LENGTH } from './document.mjs';
export async function initialText(request=fetch) {
  try {
    const response=await request('/initial-text',{cache:'no-store'});
    if(!response.ok)return null;
    const d=await response.json();
    if(typeof d.text!=='string'||d.text.length>MAX_LENGTH||!d.text.trim())return null;
    return {text:d.text,location:typeof d.location==='string'&&d.location.length<=540?d.location:''};
  } catch (_) { return null; }
}
export function guessLanguage(text){
 const counts=[
   ['hy',(text.match(/[\u0531-\u0556\u0561-\u0587]/g)||[]).length],
   ['ru',(text.match(/[А-Яа-яЁё]/g)||[]).length],
   ['en',(text.match(/[A-Za-z]/g)||[]).length]
 ].sort((a,b)=>b[1]-a[1]);
 return counts[0][1]>counts[1][1]?counts[0][0]:null;
}
