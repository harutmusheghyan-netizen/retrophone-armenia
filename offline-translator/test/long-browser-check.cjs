const {chromium}=require('playwright');
const {strict:assert}=require('node:assert');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--disable-background-networking','--disable-component-update','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']});
 try{
  const p=await b.newPage();let blocked=0;
  await p.route('**/*',async r=>{
   if(r.request().url().startsWith('http://127.0.0.1:8911/'))await r.continue();
   else{blocked++;await r.abort();}
  });
  p.on('pageerror',e=>console.error(e.message));
  p.on('console',x=>{if(x.type()==='error')console.error(x.text().slice(0,600));});
  await p.goto('http://127.0.0.1:8911/index.html');
  await p.selectOption('#to','en');
  const tooLong='а '.repeat(8500);
  await p.fill('#input',tooLong);await p.click('#translate');
  await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('16 000'));
  assert.equal(await p.inputValue('#input'),tooLong);
  await p.fill('#input','  Сохраните файл, прежде чем выключать телефон.\n\nОткройте страницу 12 и прочитайте первую главу.');
  await p.click('#translate');
  await p.waitForFunction(()=>!document.querySelector('#translate').disabled,{},{timeout:150000});
  const out=await p.inputValue('#output');
  assert.match(out,/^  Save the file/i);assert.match(out,/\n\n.*12/s);
  assert.equal(blocked,0);
  console.log(out);console.log('PASS: browser WASM, full input retained, paragraph layout and no outbound requests.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1);});
