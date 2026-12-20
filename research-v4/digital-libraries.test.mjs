import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {searchWikisource} from './wikisource-library.mjs';
import {searchGutenberg} from './gutenberg-library.mjs';

test('Wikisource extracts text but not navigation or scripts and uses a permanent revision',async()=>{
 const calls=[];
 const fetcher=async(u,o)=>{
  calls.push(u);assert.equal(u.origin,'https://hy.wikisource.org');assert.equal(o.redirect,'error');
  if(u.searchParams.get('list'))return Response.json({query:{search:[{pageid:4,ns:0,title:'Փորձնական գիրք',url:'https://example.invalid'}]}});
  assert.equal(u.searchParams.get('pageid'),'4');
  return Response.json({parse:{pageid:4,revid:9,properties:{notoc:''},text:'<div><div class="noprint">ՀԱՏՎԱԾ՝ կեղծ վերնագիր</div><p>Մի անգամ հանդիպեցին հին ընկերները &amp; զրուցեցին։</p><script>ignored()</script></div>'}});
 };
 const r=await searchWikisource('"հին ընկերները"',{language:'hy',fetcher});
 assert.equal(r.results[0].source,'https://hy.wikisource.org/wiki/Special:PermanentLink/9');
 assert.match(r.results[0].text,/հին ընկերները/);assert.doesNotMatch(r.results[0].text,/կեղծ|ignored/);
 assert.equal(calls.length,2);
 const no=await searchWikisource('"կեղծ վերնագիր"',{language:'hy',fetcher});assert.equal(no.results.length,0);
 await assert.rejects(searchWikisource('x',{language:'example.org',fetcher}));
});
test('Gutenberg uses a local catalogue and does not request book bytes without an explicit public-domain record',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'retrophone-gutenberg-'));
 try{
  const catalogPath=join(dir,'gutenberg-catalog.csv');
  await writeFile(catalogPath,'Text#,Type,Title,Language\n11,Text,Example Reading,en\n', {mode:0o600});
  const rdf=(rights,id=11)=>`<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:pgterms="http://www.gutenberg.org/2009/pgterms/"><pgterms:ebook rdf:about="ebooks/${id}"><dcterms:rights>${rights}</dcterms:rights></pgterms:ebook></rdf:RDF>`;
  let bodyRequests=0, rights='Copyrighted.', id=11;
  const fetcher=async(u,o)=>{
   assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');
   if(u.includes('gutenberg.org'))return new Response(rdf(rights,id),{headers:{'content-type':'application/rdf+xml'}});
   assert.equal(u,'https://mirror.csclub.uwaterloo.ca/gutenberg/1/11/11-0.txt');bodyRequests++;
   return new Response('*** START OF THE PROJECT GUTENBERG EBOOK 11 ***\n\nTitle\n\n'+('A passage from the work as held by the library. '.repeat(6))+'\n\n*** END OF THE PROJECT GUTENBERG EBOOK 11 ***',{headers:{'content-type':'text/plain'}});
  };
  assert.equal((await searchGutenberg('Example Reading',{catalogPath,fetcher})).results.length,0);
  rights='Public domain in the USA.';id=12;
  assert.equal((await searchGutenberg('Example Reading',{catalogPath,fetcher})).results.length,0);assert.equal(bodyRequests,0);
  id=11;const yes=await searchGutenberg('Example Reading',{catalogPath,fetcher});
  assert.equal(yes.results[0].kind,'library_text');assert.match(yes.results[0].text,/A passage from the work/);assert.equal(bodyRequests,1);
 }finally{await rm(dir,{recursive:true,force:true});}
});
