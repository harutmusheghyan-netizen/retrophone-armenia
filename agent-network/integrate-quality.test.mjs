import test from 'node:test';
import assert from 'node:assert/strict';
import {embedAiLab,removeAiLab} from './integrate-quality.mjs';
import {readFile} from 'node:fs/promises';
const demo=await readFile(new URL('./owner-preview.html',import.meta.url),'utf8');
const anchor='<section id="quality-ai-agents">';
const html='<!doctype html><html><head><style>body{color:red}</style></head><body><nav>Контроль качества</nav>'+anchor+'<p>Existing data</p></section></body></html>';
test('embedding preserves every existing byte and uses isolated demo frame',()=>{
 const out=embedAiLab(html,anchor,demo);
 assert.equal(removeAiLab(out),html);
 assert.ok(out.includes(anchor+'<!-- RP_AI_LAB_START -->'));
 assert.ok(out.includes('sandbox="allow-scripts"'));
 assert.ok(!out.includes('allow-same-origin'));
 assert.ok(out.includes('srcdoc="&lt;!doctype html'));
});
test('fails closed for incomplete source, ambiguous target or duplicate integration',()=>{
 assert.throws(()=>embedAiLab(html.slice(0,-10),anchor,demo));
 assert.throws(()=>embedAiLab(html, '<section id="missing">',demo));
 assert.throws(()=>embedAiLab(html.replace(anchor,anchor+anchor),anchor,demo));
 assert.throws(()=>embedAiLab(embedAiLab(html,anchor,demo),anchor,demo));
});
