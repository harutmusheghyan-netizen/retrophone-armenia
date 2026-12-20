// Local-only capability probes. No installation, network, or user data.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {DatabaseSync} from 'node:sqlite';
const exec=promisify(execFile);
async function probe(command,args,pattern){
 let output;
 try{const r=await exec(command,args,{timeout:3000,maxBuffer:64000,encoding:'utf8',killSignal:'SIGKILL'});output=r.stdout+'\n'+r.stderr;}
 catch(e){if(typeof e.code!=='number'||e.killed)return {available:false,output:''};output=(e.stdout??'')+'\n'+(e.stderr??'');}
 return {available:pattern.test(output),output};
}
export async function inspectBetaRuntime({runner=probe}={}){
 const [python,pdf,djvu,raster,djvuRaster,tess]=await Promise.all([
  runner('python3',['--version'],/Python 3\./i),
  runner('pdftotext',['-v'],/pdftotext version/i),
  runner('djvused',['--help'],/djvused/i),
  runner('pdftoppm',['-v'],/pdftoppm version/i),
  runner('ddjvu',['--help'],/ddjvu/i),
  runner('tesseract',['--list-langs'],/List of available languages/i)
 ]);
 let sqlite=false;
 try{const db=new DatabaseSync(':memory:');try{sqlite=db.prepare('SELECT 1 AS ok').get().ok===1;}finally{db.close();}}catch{}
 const supported=['eng','rus','hye'];
 const languages=tess.available?supported.filter(l=>tess.output.split(/\r?\n/).some(line=>line.trim()===l)):[];
 const pdfOcr=pdf.available&&raster.available&&languages.length>0;
 const djvuOcr=djvu.available&&djvuRaster.available&&languages.length>0;
 return {release:'4.0-beta.1',sqlite,formats:{txt:true,pdf:pdf.available,epub:python.available,fb2:python.available,djvu:djvu.available},ocr:{pdf:pdfOcr,languages:(pdfOcr||djvuOcr)?languages:[],djvu:djvuOcr},localOnly:true,publicationAllowed:false};
}
