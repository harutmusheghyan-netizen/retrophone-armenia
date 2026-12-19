// Server-side direct PostgreSQL adapter for a separately provisioned Supabase Preview only.
// Inject a restricted TLS-enabled pool (node-postgres compatible); never expose credentials.
import {tokenizeTerms} from './document-index.mjs';
const PROD='aikxbgixitaaatkmcols',HASH=/^[a-f0-9]{64}$/;
const SEARCH=`WITH hits AS (
 SELECT document_id,start_offset,(count(*)::double precision/$1)*(1+sum(weight)) AS score
 FROM research_library.terms WHERE term=ANY($2::text[]) GROUP BY document_id,start_offset
 ORDER BY score DESC,start_offset,document_id LIMIT $3
) SELECT h.score,d.id,d.source,d.title,d.format,c.start_offset,c.body,c.locator,c.section_offset,c.extraction_method,c.ocr_confidence,c.ocr_languages
 FROM hits h JOIN research_library.documents d ON d.id=h.document_id
 JOIN research_library.chunks c ON c.document_id=h.document_id AND c.start_offset=h.start_offset
 ORDER BY h.score DESC,c.start_offset,d.id`;
function hit(r){
 return {documentId:r.id,source:r.source,title:r.title,format:r.format,start:r.start_offset,text:r.body,score:Number(r.score),status:'unverified_document_text',...(r.locator?{locator:r.locator,sectionOffset:r.section_offset}:{}),...(r.extraction_method==='ocr'?{extractionMethod:'ocr',ocrConfidence:r.ocr_confidence==null?null:Number(r.ocr_confidence),ocrLanguages:r.ocr_languages}:{})};
}
function weights(text){const terms=new Map();for(const t of tokenizeTerms(text))terms.set(t,(terms.get(t)||0)+1);return [...terms].map(([term,n])=>({term,weight:Math.log1p(n)}));}
export async function openPreviewPostgresLibrary(pool,{projectRef,write=false}={}){
 if(typeof projectRef!=='string'||!/^[a-z0-9_-]{5,80}$/.test(projectRef)||projectRef===PROD)throw Error('Separate Preview project required');
 if(!pool||typeof pool.query!=='function'||(write&&typeof pool.connect!=='function'))throw Error('Invalid PostgreSQL pool');
 async function guard(client){
  const r=await client.query('SELECT environment,project_ref FROM research_library.preview_guard WHERE singleton=true');
  if(r.rows?.length!==1||r.rows[0].environment!=='preview'||r.rows[0].project_ref!==projectRef)throw Error('Preview database guard mismatch');
 }
 await guard(pool);
 async function search(query,limit=20){
  if(typeof query!=='string'||query.length>500||!Number.isInteger(limit)||limit<1||limit>100)throw Error('Invalid search query');
  const terms=[...new Set(tokenizeTerms(query))];if(!terms.length)return [];
  if(terms.length>100)throw Error('Too many search terms');
  return (await pool.query(SEARCH,[terms.length,terms,limit])).rows.map(hit);
 }
 async function exportDocument(id){
  if(typeof id!=='string'||!HASH.test(id))throw Error('Invalid document ID');
  const d=(await pool.query('SELECT id,source,title,format,indexed_at FROM research_library.documents WHERE id=$1',[id])).rows[0];
  if(!d)return null;
  const chunks=(await pool.query('SELECT document_id,start_offset,body,locator,section_offset,extraction_method,ocr_confidence,ocr_languages FROM research_library.chunks WHERE document_id=$1 ORDER BY start_offset',[id])).rows;
  return {document:d,chunks};
 }
 async function stats(){
  const r=(await pool.query('SELECT (SELECT count(*) FROM research_library.documents)::int AS documents,(SELECT count(*) FROM research_library.chunks)::int AS chunks')).rows[0];
  return {documents:r.documents,chunks:r.chunks};
 }
 // Explicit one-document copy of an already approved, indexed local record.
 async function importDocument(record,{approved=false}={}){
  if(!write||approved!==true)throw Error('Preview writer and explicit import approval required');
  const d=record?.document,c=record?.chunks;
  if(!d||!HASH.test(d.id)||typeof d.source!=='string'||!d.source.startsWith('https://')||typeof d.title!=='string'||d.title.length>1000||!['txt','pdf','djvu','epub','fb2'].includes(d.format)||!Array.isArray(c)||!c.length||c.length>4000||c.some(x=>x.document_id!==d.id||!Number.isSafeInteger(x.start_offset)||x.start_offset<0||typeof x.body!=='string'||Array.from(x.body).length>1200)||new Set(c.map(x=>x.start_offset)).size!==c.length||c.reduce((n,x)=>n+x.body.length,0)>2500000)throw Error('Invalid document export');
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   await guard(client);
   const inserted=await client.query('INSERT INTO research_library.documents(id,source,title,format) VALUES($1,$2,$3,$4) ON CONFLICT(id) DO NOTHING',[d.id,d.source,d.title,d.format]);
   if(!inserted.rowCount){
    const old=(await client.query('SELECT source,format FROM research_library.documents WHERE id=$1',[d.id])).rows[0];
    if(!old||old.source!==d.source||old.format!==d.format)throw Error('Document identity collision');
    const stored=(await client.query('SELECT start_offset,body FROM research_library.chunks WHERE document_id=$1 ORDER BY start_offset',[d.id])).rows;
    const expected=c.map(x=>({start_offset:x.start_offset,body:x.body})).sort((a,b)=>a.start_offset-b.start_offset);
    if(JSON.stringify(stored)!==JSON.stringify(expected))throw Error('Existing document content differs; review manually');
   }else{
    await client.query(`INSERT INTO research_library.chunks(document_id,start_offset,body,locator,section_offset,extraction_method,ocr_confidence,ocr_languages)
     SELECT $1,x.start_offset,x.body,x.locator,x.section_offset,x.extraction_method,x.ocr_confidence,x.ocr_languages
     FROM jsonb_to_recordset($2::jsonb) AS x(start_offset integer,body text,locator jsonb,section_offset integer,extraction_method text,ocr_confidence numeric,ocr_languages text)`,[d.id,JSON.stringify(c)]);
   }
   // Bounded batches keep request size small and support idempotent index backfill.
   for(const chunk of c){
    const terms=weights(chunk.body);
    if(terms.length)await client.query(`INSERT INTO research_library.terms(term,document_id,start_offset,weight)
     SELECT x.term,$1,$2,x.weight FROM jsonb_to_recordset($3::jsonb) AS x(term text,weight double precision)
     ON CONFLICT(term,document_id,start_offset) DO NOTHING`,[d.id,chunk.start_offset,JSON.stringify(terms)]);
   }
   await client.query('COMMIT');
   return {documentId:d.id,inserted:!!inserted.rowCount};
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
 }
 return {search,exportDocument,stats,importDocument};
}
