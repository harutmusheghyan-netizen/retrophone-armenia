// Offline OCR for PDF and DjVu pages, no cloud APIs. Caller must use an isolated worker.
import {join} from 'node:path';
import {rm,stat} from 'node:fs/promises';
export function validateOcrOptions(value){
 if(value===false||value===undefined)return null;
 if(value===true)value={};
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid OCR options');
 const {languages='eng',maxPages=5,fromPage=1}=value;
 if(typeof languages!=='string'||!/^([a-z]{3})(\+[a-z]{3}){0,4}$/.test(languages))throw Error('Invalid OCR languages');
 if(!Number.isInteger(maxPages)||maxPages<1||maxPages>10)throw Error('Invalid OCR page limit');
 if(!Number.isSafeInteger(fromPage)||fromPage<1||fromPage>2000)throw Error('Invalid OCR starting page');
 return {languages,maxPages,fromPage};
}
// Tesseract TSV includes word-level confidence. It is an OCR heuristic, not fact verification.
export function parseTsv(tsv){
 const [header,...rows]=tsv.split(/\r?\n/);
 if(header!=='level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext')throw Error('Invalid Tesseract TSV output');
 const words=[];let lastLine='',confSum=0,count=0;
 for(const line of rows){
  const c=line.split('\t');
  if(c.length<12||c[0]!=='5')continue;
  const word=c.slice(11).join('\t').trim(),conf=Number(c[10]);
  if(!word||!Number.isFinite(conf)||conf<0||conf>100)continue;
  const lineId=c.slice(1,5).join(':');
  if(words.length)words.push(lastLine===lineId?' ':'\n');
  words.push(word);lastLine=lineId;confSum+=conf;count++;
 }
 return {text:words.join(''),ocrConfidence:count?Math.round(confSum/count*10)/10:null};
}
export async function recognizeScannedPage({file,dir,page,languages,run,format='pdf'}){
 if(format!=='pdf'&&format!=='djvu')throw Error('Unsupported page OCR format');
 if(!Number.isSafeInteger(page)||page<1||page>2000)throw Error('Invalid OCR page');
 const prefix=join(dir,'ocr-page-'+page),image=prefix+(format==='pdf'?'.png':'.pgm');
 try{
  if(format==='djvu')await run('ddjvu',['-format=pgm','-page='+page,'-size=2500x2500',file,image]);
  else await run('pdftoppm',['-f',String(page),'-l',String(page),'-singlefile','-scale-to','2500','-gray','-png',file,prefix]);
  const info=await stat(image);
  if(!info.isFile()||info.size<1||info.size>12_000_000)throw Error('OCR image size limit exceeded');
  return parseTsv(await run('tesseract',[image,'stdout','-l',languages,'--psm','3','-c','tessedit_create_tsv=1']));
 }finally{await rm(image,{force:true});}
}

export const recognizePdfPage=options=>recognizeScannedPage({...options,format:'pdf'});

// Assemble batches only when the exact same source bytes were used. Keep native text,
// otherwise prefer the OCR attempt with the higher mean word confidence.
export function mergePagedExtractions(batches,format=batches?.[0]?.format){
 if(format!=='pdf'&&format!=='djvu')throw Error('Unsupported merge format');
 if(!Array.isArray(batches)||!batches.length||batches.length>2000)throw Error('Invalid page batches');
 const hash=batches[0]?.contentSha256;
 if(typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash)||batches.some(b=>b.format!==format||b.contentSha256!==hash||!Array.isArray(b.sections)))throw Error('Document identity mismatch');
 const pages=new Map(),unresolved=new Set();
 for(const batch of batches){
  for(const page of batch.ocrReport?.unresolved??[])unresolved.add(page);
  for(const section of batch.sections){
   const page=section.locator?.number;
   if(section.locator?.type!=='page'||!Number.isSafeInteger(page)||page<1||page>2000||typeof section.text!=='string')throw Error('Invalid merged page');
   if(!section.text.trim())continue;
   const prev=pages.get(page);
   if(!prev||(prev.extractionMethod==='ocr'&&(section.extractionMethod!=='ocr'||(section.ocrConfidence??-1)>(prev.ocrConfidence??-1))))pages.set(page,section);
  }
 }
 const sections=[...pages.values()].sort((a,b)=>a.locator.number-b.locator.number);
 if(sections.reduce((n,s)=>n+s.text.length,0)>2_000_000)throw Error('Merged text limit exceeded');
 return {format,contentSha256:hash,sections,status:sections.length?'unverified_document_text':'needs_ocr',ocrReport:{unresolved:[...unresolved].filter(n=>!pages.has(n)).sort((a,b)=>a-b),batchCount:batches.length}};
}

export const mergePdfExtractions=batches=>mergePagedExtractions(batches,'pdf');
