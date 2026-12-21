const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']});
 try{
  const p=await b.newPage();let forbidden=0,ready=0;
  await p.route('**/*',r=>{
   let u=r.request().url();
   if(u==='http://127.0.0.1:8911/models-ready'){ready++;return r.fulfill({json:{ready:false}});}
   if(!u.startsWith('http://127.0.0.1:8911/')||u.includes('/models/')){forbidden++;return r.abort();}
   return r.continue();
  });
  await p.goto('http://127.0.0.1:8911/index.html');
  await p.selectOption('#from','hy');await p.selectOption('#to','ru');
  const original='Բարև ձեզ  հարգելիս կխնդրեմ ասեք ժամը քանիսն է';
  await p.fill('#input',original);await p.click('#translate');
  await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('проверенные фразы'));
  assert.equal(await p.inputValue('#input'),original);
  assert.equal(await p.inputValue('#output'),'Здравствуйте! Скажите, пожалуйста, который час?');
  assert.equal(ready,0);
  await p.fill('#input','Ես դեռ չգիտեմ՝ ժամը քանիսն է։');await p.click('#translate');
  await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('Сначала добавь оба файла'));
  assert.equal(ready,1);assert.equal(forbidden,0);assert.equal(await p.inputValue('#output'),'');
  console.log('PASS: screen translates screenshot without model or network; unknown negative sentence does not receive the time question.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1);});
