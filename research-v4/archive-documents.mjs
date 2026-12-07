// Discover publicly listed document files, not authorization to redistribute.
export async function listArchiveDocuments(id,{fetcher=fetch}={}){
 if(typeof id!=='string'||!/^[A-Za-z0-9_.-]{1,150}$/.test(id)||id==='.'||id==='..')throw Error('Invalid archive identifier');
 const r=await fetcher('https://archive.org/metadata/'+encodeURIComponent(id),{signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('Archive HTTP '+r.status);
 const d=await r.json();
 if(d.is_dark||['true',true,'1',1].includes(d.metadata?.['access-restricted-item']))return [];
 return (d.files??[]).filter(f=>!['true',true,'1',1].includes(f.private)&&typeof f.name==='string'&&/\.(pdf|epub|djvu|fb2|mobi|txt|docx?|rtf|chm|odt)$/i.test(f.name)&&Number(f.size)>0&&Number(f.size)<=25000000).map(f=>({name:f.name,size:Number(f.size),format:f.name.split('.').pop().toLowerCase(),url:'https://archive.org/download/'+encodeURIComponent(id)+'/'+encodeURIComponent(f.name),source:'https://archive.org/details/'+encodeURIComponent(id),rights:d.metadata?.licenseurl??null,status:'access_and_rights_review_required'}));
}
