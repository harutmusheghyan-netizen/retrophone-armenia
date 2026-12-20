import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {languages,messages,localeOf,translate,translateError,number} from './panel/i18n.mjs';
import {createLibraryPanel} from './panel-server.mjs';
test('three complete catalogues with identical keys and interpolation placeholders',async()=>{
 const keys=Object.keys(messages.ru).sort();
 for(const lang of languages){
  assert.deepEqual(Object.keys(messages[lang]).sort(),keys);
  for(const key of keys){
   assert.ok(messages[lang][key].trim());
   assert.deepEqual(messages[lang][key].match(/\{[a-zA-Z]+\}/g)?.sort()??[],messages.ru[key].match(/\{[a-zA-Z]+\}/g)?.sort()??[]);
  }
  assert.ok(translate(lang,'evidenceSummary',{candidates:2,differences:3}).includes('2'));
  assert.ok(!translate(lang,'filesFound',{count:4}).includes('{'));
  assert.notEqual(translateError(lang,'INVALID_REQUEST'),'INVALID_REQUEST');
  assert.ok(number(lang,1200).length>0);
 }
 assert.equal(localeOf('invalid'),'ru');assert.equal(localeOf(null),'ru');
 assert.equal(translate('hy','battery_capacity_mah'),'Մարտկոցի տարողություն');
 const html=await readFile(new URL('./panel/index.html',import.meta.url),'utf8');
 for(const m of html.matchAll(/data-i18n(?:-aria|-placeholder)?="([^"]+)"/g))assert.ok(keys.includes(m[1]),m[1]);
 for(const lang of languages)assert.match(html,new RegExp('value="'+lang+'"'));
});
test('translation module is authenticated and errors include stable codes',async()=>{
 const listener=createServer();listener.listen(0,'127.0.0.1');await once(listener,'listening');const port=listener.address().port;await new Promise(r=>listener.close(r));
 const token='test-token-for-localization-123456',origin='http://127.0.0.1:'+port;
 const library={stats:()=>({documents:1,chunks:2}),search:()=>[]};
 const queue={list:()=>[],stats:()=>({})};
 const server=createLibraryPanel({library,queue,token,port});server.listen(port,'127.0.0.1');await once(server,'listening');
 try{
  const auth='Basic '+Buffer.from('operator:'+token).toString('base64');
  assert.equal((await fetch(origin+'/i18n.mjs')).status,401);
  const result=await fetch(origin+'/i18n.mjs',{headers:{authorization:auth}});
  assert.equal(result.status,200);assert.match(await result.text(),/Հետազոտական գրադարան/);
  const denied=await fetch(origin+'/api/run',{method:'POST',headers:{authorization:auth,origin:'https://invalid.example','content-type':'application/json','x-library-ui':'1'},body:'{}'});
  assert.equal((await denied.json()).code,'INVALID_REQUEST');
  const bad=await fetch(origin+'/api/search',{method:'POST',headers:{authorization:auth,origin,'content-type':'application/json','x-library-ui':'1'},body:'{"query":""}'});
  assert.equal((await bad.json()).code,'OPERATION_FAILED');
 }finally{await new Promise(r=>server.close(r));}
});
class NodeMock {
 constructor(tag='div'){this.tag=tag;this.children=[];this.dataset={};this.attributes={};this.value='';this.events={};this._text='';}
 set textContent(text){this._text=String(text);this.children=[];}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this._text='';this.children=nodes;}
 setAttribute(k,v){this.attributes[k]=v;}
 addEventListener(k,fn){this.events[k]=fn;}
}
test('locale switching updates live UI and keeps original source text and drafts without network calls',async()=>{
 const old={document:globalThis.document,localStorage:globalThis.localStorage,fetch:globalThis.fetch,FormData:globalThis.FormData};
 const ids=Object.fromEntries(['status','language','documents','chunks','pending','ready','sources','capabilities','manual-sources','jobs','rights','results','discovery','evidence-results','refresh','search','search-web','discover','archive','run','evidence'].map(id=>[id,new NodeMock()]));
 const heading=new NodeMock('h1');heading.dataset.i18n='heading';
 const field=new NodeMock('input');field.dataset.i18nPlaceholder='searchPlaceholder';field.dataset.i18nAria='searchLabel';field.value='Nokia 3310';
 const doc={documentElement:{lang:'ru'},title:'',getElementById:id=>ids[id],createElement:tag=>new NodeMock(tag),querySelectorAll:s=>s==='[data-i18n]'?[heading]:s==='[data-i18n-placeholder]'||s==='[data-i18n-aria]'?[field]:[]};
 const prefs=new Map([['retrophone.researchLibrary.language','hy']]);
 const calls=[];
 const quote='Nokia source original ёмкость մարտկոց';
 const job={key:'job',candidate:{fingerprint:'rev',title:'Manual original',name:'manual.txt',size:1024,license:null,metadataSource:'https://example.org/book',approvalEligible:true},state:'pending_review',error:'HTTP 429'};
 try{
  globalThis.document=doc;globalThis.localStorage={getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v)};globalThis.FormData=class{get(){return 'Nokia 3310';}};
  globalThis.fetch=async path=>{calls.push(path);return {ok:true,status:200,json:async()=>path==='/api/status'?{library:{documents:2,chunks:5},queue:{pending_review:1},capabilities:{release:'4.0-beta.1',formats:{pdf:true,djvu:false},ocr:{pdf:true,languages:['eng']}},jobs:[job],sources:[{id:'loc',name:'Library of Congress'}],manualSources:[{id:'nokiaDesign',name:'Nokia Archive',url:'https://nokiadesignarchive.aalto.fi/about.html'}]}:path==='/api/search'?{results:[{title:'Original title',text:quote,locator:{type:'page',number:4},source:'https://example.org/book'}]}:path==='/api/adaptive-search'?{results:[{kind:'web_text',title:'Web title',text:'Web evidence',source:'https://ru.wikipedia.org/wiki/Special:PermanentLink/42'}],errors:[],attempts:[{sourceName:'Crossref'},{sourceName:'Wikipedia'}]}:{unreviewed:[],observedDifferences:[]}};};
  await import('./panel/panel.js?locale-fixture');
  await new Promise(r=>setImmediate(r));
  assert.equal(doc.documentElement.lang,'hy');assert.equal(heading.textContent,messages.hy.heading);assert.ok(ids.capabilities.textContent.includes('DJVU · '+messages.hy.missingLocal));
  assert.match(ids.jobs.textContent,/Իրավունքների ստուգում/);assert.ok(ids['manual-sources'].textContent.includes(messages.hy.nokiaDesign));
  const findInput=node=>node.tag==='input'?node:node.children.map(findInput).find(Boolean);
  assert.equal(findInput(ids.jobs),undefined);
  let note=findInput(ids.rights);note.value='Reviewed rights specific file';note.events.input();
  ids.search.onsubmit({preventDefault(){}});await new Promise(r=>setImmediate(r));
  assert.ok(ids.results.textContent.includes(quote));assert.match(ids.results.textContent,/Էջ 4/);
  const before=calls.length;
  ids.language.value='en';ids.language.events.change();
  assert.equal(calls.length,before);assert.ok(ids.capabilities.textContent.includes('OCR EN · '+messages.en.availableLocal));assert.ok(ids['manual-sources'].textContent.includes(messages.en.nokiaDesign));assert.equal(doc.documentElement.lang,'en');assert.equal(heading.textContent,messages.en.heading);
  assert.match(ids.results.textContent,/Page 4/);assert.ok(ids.results.textContent.includes(quote));assert.match(ids.jobs.textContent,/Rights review/);
  note=findInput(ids.rights);assert.equal(note.value,'Reviewed rights specific file');
  assert.equal(field.value,'Nokia 3310');assert.equal(field.placeholder,messages.en.searchPlaceholder);
  assert.equal(prefs.get('retrophone.researchLibrary.language'),'en');
  ids.language.value='ru';ids.language.events.change();
  assert.equal(doc.documentElement.lang,'ru');assert.match(ids.results.textContent,/Страница 4/);assert.ok(ids.results.textContent.includes(quote));
  assert.equal(calls.length,before);
  assert.ok(!calls.includes('/api/adaptive-search'));
  ids['search-web'].checked=true;
  ids.search.onsubmit({preventDefault(){}});await new Promise(r=>setImmediate(r));
  assert.deepEqual(calls.slice(before),['/api/search','/api/adaptive-search']);
  assert.ok(ids.results.textContent.includes(quote)&&ids.results.textContent.includes('Web evidence'));
  assert.ok(ids.results.textContent.includes(messages.ru.webPassage));
 }finally{for(const [key,value] of Object.entries(old)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}
});

test('task list has five localized links to distinct functional sections',async()=>{
 const html=await readFile(new URL('./panel/index.html',import.meta.url),'utf8');
 const nav=html.match(/<nav class="task-list"[\s\S]*?<\/nav>/)[0];
 const pairs=[...nav.matchAll(/href="#([^"]+)" data-i18n="([^"]+)"/g)];
 assert.deepEqual(pairs.map(x=>messages.ru[x[2]]),['Глубокий поиск','Международные источники','Очередь загрузки книг','Проверка прав и лицензий','Сравнение характеристик']);
 for(const [,id,key] of pairs){assert.ok(html.includes('id="'+id+'"'));for(const lang of languages)assert.ok(messages[lang][key]);}
});
