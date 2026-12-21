const {chromium}=require('playwright');
const {strict:assert}=require('node:assert');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--disable-background-networking','--disable-component-update','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']});
 try{
  const p=await b.newPage();let blocked=0;
  const text='Խնդրում եմ բացել պատուհանը։\n\nՍենյակում շատ շոգ է։';
  await p.route('**/*',async r=>{
   const url=r.request().url();
   if(url==='http://127.0.0.1:8911/initial-text'){
     await r.fulfill({json:{text,location:'Тестовая книга · Страница 2'}});
   }else if(url.startsWith('http://127.0.0.1:8911/'))await r.continue();
   else{blocked++;await r.abort();}
  });
  p.on('pageerror',e=>console.error(e.message));
  p.on('console',x=>{if(x.type()==='error')console.error(x.text().slice(0,600));});
  await p.goto('http://127.0.0.1:8911/index.html');
  await p.waitForFunction(()=>document.querySelector('#input').value.includes('պատուհանը'));
  assert.equal(await p.inputValue('#input'),text);
  assert.equal(await p.inputValue('#from'),'hy');
  assert.equal(await p.locator('#context').textContent(),'Тестовая книга · Страница 2');
  await p.selectOption('#to','en');
  await p.click('#translate');
  await p.waitForFunction(()=>!document.querySelector('#translate').disabled,{},{timeout:160000});
  const out=await p.inputValue('#output');
  assert.match(out,/open the window/i);assert.match(out,/\n\n.*hot/i);
  assert.equal(blocked,0);
  console.log(out);console.log('PASS: locally handed-off Armenian page and source label, original intact, English translation in WebAssembly with no network.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1);});
