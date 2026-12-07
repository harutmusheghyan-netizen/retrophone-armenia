// Embed the existing demo INSIDE the existing quality-control / AI-agents tab.
// Requires an exact unique, reviewed anchor from the full approved HTML.
// Does not fetch anything, alter global CSS or change top-level menus.
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const start='<!-- RP_AI_LAB_START -->',end='<!-- RP_AI_LAB_END -->';
const attr=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function embedAiLab(html,anchor,demo){
 if(typeof html!=='string'||!/<\/html\s*>/i.test(html)||html.includes('[truncated]'))throw Error('complete approved source required');
 if(typeof anchor!=='string'||anchor.length<15||html.split(anchor).length!==2)throw Error('unique reviewed insertion anchor required');
 if(html.includes(start)||html.includes(end))throw Error('already integrated');
 if(typeof demo!=='string'||!demo.includes('Демонстрационный интерфейс')||!/<\/html\s*>/i.test(demo))throw Error('reviewed static demo required');
 // Place anchor immediately after the opening tag of an existing verified tab container.
 const block=start+'<details id="rp-ai-lab-integrated"><summary>RetroPhone AI Lab</summary><p>Preview — демонстрационные данные. Подключение реальных агентов не выполнено.</p><iframe title="RetroPhone AI Lab" sandbox="allow-scripts" referrerpolicy="no-referrer" loading="lazy" style="width:100%;min-height:780px;border:0" srcdoc="'+attr(demo)+'"></iframe></details>'+end;
 return html.replace(anchor,()=>anchor+block);
}
export function removeAiLab(html){const a=html.indexOf(start),b=html.indexOf(end);if(a<0||b<a||html.indexOf(start,a+start.length)!==-1||html.indexOf(end,b+end.length)!==-1)throw Error('invalid integration markers');return html.slice(0,a)+html.slice(b+end.length);}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [source,anchorFile,demoFile,dest]=process.argv.slice(2);
 if(!source||!anchorFile||!demoFile||!dest)throw Error('usage: node integrate-quality.mjs source.html approved-anchor.txt owner-preview.html output.html');
 const [html,anchor,demo]=await Promise.all([source,anchorFile,demoFile].map(f=>readFile(f,'utf8')));
 const result=embedAiLab(html,anchor,demo);if(removeAiLab(result)!==html)throw Error('original source mismatch');
 await writeFile(dest,result,{flag:'wx',mode:0o600});
}
