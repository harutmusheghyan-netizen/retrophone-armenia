const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROME || '/usr/bin/chromium',args:['--no-sandbox','--disable-background-networking','--disable-component-update','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']});
try{
const p=await b.newPage(); let external=0;
await p.route('**/*', async r=>{
 if(!r.request().url().startsWith('http://127.0.0.1:8911/')) { external++;await r.abort(); }
 else await r.continue();
});
p.on('console',x=>{if(x.type()==='error')console.error(x.text().slice(0,360));});
p.on('pageerror',x=>console.error(x.message));
await p.goto('http://127.0.0.1:8911/index.html');
await p.fill('#input','кнгиа');
await p.click('#dictionary');
await p.waitForFunction(()=>document.querySelector('#output').value.includes('книга'));
await p.selectOption('#to','en');
await p.fill('#input','Сохраните файл, прежде чем выключать телефон.');
await p.click('#translate');
await p.waitForFunction(()=>document.querySelector('#translate').disabled===false,{},{timeout:150000});
const out=await p.inputValue('#output');
const status=await p.locator('#status').textContent();
if(!/save.+file/i.test(out)||external)throw Error(JSON.stringify({out,status,external}));
console.log('Browser, outbound blocked: '+out);
}finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1);});
