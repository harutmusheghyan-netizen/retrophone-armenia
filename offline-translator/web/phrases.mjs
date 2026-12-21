/**
 * Small reviewed phrase memory for complete conversational utterances.
 * Never rewrite word fragments within an unknown utterance. The original
 * stays intact; normalization below is used for matching only.
 */
const keyHy=s=>s.normalize('NFC').toLocaleLowerCase('hy')
  .replace(/և/gu,'եւ')
  .replace(/[՚՛՜՝՞՟]/gu,'')
  .replace(/[.,!?։…«»]/gu,' ')
  .trim().replace(/\s+/gu,' ');

const rows = [
  [['բարև ձեզ','բարեւ ձեզ'], 'Здравствуйте!', 'Hello!'],
  [['բարի լույս'], 'Доброе утро!', 'Good morning!'],
  [['ինչպես եք','ոնց եք'], 'Как у вас дела?', 'How are you?'],
  [['շնորհակալություն օգնության համար','շնորհակալ եմ օգնության համար'], 'Спасибо за помощь.', 'Thank you for your help.'],
  [['եթե դժվար չէ'], 'Если не трудно.', 'If it’s not too much trouble.'],
  [['խնդրում եմ կրկնեք','կխնդրեմ կրկնեք','խնդրում եմ կրկնեք ևս մեկ անգամ'], 'Повторите, пожалуйста.', 'Please repeat that.'],
  [['ներողություն չեմ հասկանում','կներեք չեմ հասկանում'], 'Извините, я не понимаю.', 'Sorry, I don’t understand.'],
  [['չեմ հասկանում'], 'Я не понимаю.', 'I don’t understand.']
];
const fixed=new Map();
for(const [variants,ru,en] of rows)
 for(const v of variants)fixed.set(keyHy(v),[ru,en]);
// The order of “time” and “what” can vary in colloquial Eastern Armenian.
// Avoid matching duration, dates, negatives or sentences that only quote it.
const time='(?:ժամը (?:քանիսն|քանին) է|(?:քանիսն|քանին) է ժամը)';
const timeQuestion=new RegExp('^(?:(բարեւ ձեզ|բարեւ) )?(?:(հարգելիս|սիրելիս) )?(?:(կխնդրեմ|խնդրում եմ) )?(?:(ասեք|ասացեք|կասեք|ասեք խնդրեմ) )?'+time+'$','u');
export function reviewedPhrase(text, from, to) {
 if(from!=='hy'||(to!=='ru'&&to!=='en')||text.length>220)return null;
 // Do not discard punctuation that could separate unrelated clauses.
 if(/[;:]/u.test(text.replace(/[:։]\s*$/u,'')))return null;
 const key=keyHy(text);
 const n=to==='ru'?0:1;
 const row=fixed.get(key);
 if(row)return row[n];
 const m=timeQuestion.exec(key);
 if(!m)return null;
 const formal=m[1]==='բարեւ ձեզ', greeted=Boolean(m[1]), polite=Boolean(m[3]||m[4]);
 const greet=greeted?(n===0?(formal?'Здравствуйте! ':'Привет! '):'Hello! '):'';
 // Gender-neutral adaptation: avoid guessing gender for հարգելիս / սիրելիս.
 return greet+(n===0?(polite?'Скажите, пожалуйста, который час?':'Который час?'):
                    (polite?'Could you tell me what time it is, please?':'What time is it?'));
}
