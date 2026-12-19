// Durable, private local acquisition queue; no network requests occur in this module.
import {DatabaseSync} from 'node:sqlite';
import {openSync,closeSync,lstatSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {validateCandidate} from './archive-acquisition.mjs';
const APP_ID=0x52505134,LEASE_MS=30*60*1000;
const states=new Set(['pending_review','ready','running','retry','indexed','needs_ocr','blocked','failed']);
export function openArchiveQueue(path){
 if(typeof path!=='string'||!path||path===':memory:')throw Error('Persistent queue path required');
 try{closeSync(openSync(path,'wx',0o600));}
 catch(e){if(e.code!=='EEXIST')throw e;const info=lstatSync(path);if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o077)!==0)throw Error('Queue file must be private (0600)');}
 const db=new DatabaseSync(path);
 const atomic=fn=>{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}};
 try{
  db.exec('PRAGMA busy_timeout=5000;');
  const app=db.prepare('PRAGMA application_id').get().application_id,version=db.prepare('PRAGMA user_version').get().user_version;
  if(app===0&&version===0){
   if(db.prepare("SELECT COUNT(*) AS n FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'").get().n!==0)throw Error('Not an empty acquisition queue');
   atomic(()=>db.exec(`CREATE TABLE jobs(
    key TEXT PRIMARY KEY,candidate TEXT NOT NULL,fingerprint TEXT NOT NULL,state TEXT NOT NULL,
    approved_fingerprint TEXT,review_note TEXT,reviewed_at INTEGER,attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt INTEGER NOT NULL DEFAULT 0,lease_token TEXT,lease_until INTEGER,
    result TEXT,error TEXT,updated_at INTEGER NOT NULL
   ); CREATE INDEX jobs_state ON jobs(state,next_attempt,updated_at);
   PRAGMA application_id=${APP_ID}; PRAGMA user_version=1;`));
  }else if(app!==APP_ID||version!==1)throw Error('Not a research acquisition queue');
 }catch(e){db.close();throw e;}
 const row=r=>r?{key:r.key,candidate:JSON.parse(r.candidate),state:r.state,approvedFingerprint:r.approved_fingerprint,reviewNote:r.review_note,attempts:r.attempts,nextAttempt:r.next_attempt,leaseToken:r.lease_token,leaseUntil:r.lease_until,result:r.result?JSON.parse(r.result):null,error:r.error,updatedAt:r.updated_at}:null;
 function get(key){return row(db.prepare('SELECT * FROM jobs WHERE key=?').get(key));}
 function enqueue(record,now=Date.now()){
  const c=validateCandidate(record);
  return atomic(()=>{
   const old=get(c.key);
   if(old?.candidate.fingerprint===c.fingerprint)return {key:c.key,changed:false,state:old.state};
   db.prepare(`INSERT INTO jobs(key,candidate,fingerprint,state,updated_at) VALUES(?,?,?,'pending_review',?)
     ON CONFLICT(key) DO UPDATE SET candidate=excluded.candidate,fingerprint=excluded.fingerprint,state='pending_review',
     approved_fingerprint=NULL,review_note=NULL,reviewed_at=NULL,attempts=0,next_attempt=0,lease_token=NULL,lease_until=NULL,result=NULL,error=NULL,updated_at=excluded.updated_at`).run(c.key,JSON.stringify(c),c.fingerprint,now);
   return {key:c.key,changed:true,state:'pending_review'};
  });
 }
 function approve(key,fingerprint,note,now=Date.now()){
  if(typeof note!=='string'||note.trim().length<10||note.length>1000)throw Error('Document-specific rights review note required');
  return atomic(()=>{
   const current=get(key);
   if(!current||!current.candidate.approvalEligible||current.candidate.fingerprint!==fingerprint||!['pending_review','blocked','failed'].includes(current.state))throw Error('Current eligible candidate review required');
   db.prepare("UPDATE jobs SET state='ready',approved_fingerprint=?,review_note=?,reviewed_at=?,attempts=0,next_attempt=0,error=NULL,result=NULL,updated_at=? WHERE key=?").run(fingerprint,note.trim(),now,now,key);
   return get(key);
  });
 }
 function claim(now=Date.now()){
  return atomic(()=>{
   db.prepare("UPDATE jobs SET state=CASE WHEN attempts>=3 THEN 'failed' ELSE 'retry' END,lease_token=NULL,lease_until=NULL,next_attempt=?,error='expired_worker_lease',updated_at=? WHERE state='running' AND lease_until<=?").run(now,now,now);
   const found=db.prepare("SELECT * FROM jobs WHERE state IN ('ready','retry') AND approved_fingerprint=fingerprint AND attempts<3 AND next_attempt<=? ORDER BY updated_at,key LIMIT 1").get(now);
   if(!found)return null;
   db.prepare("UPDATE jobs SET state='running',attempts=attempts+1,lease_token=?,lease_until=?,updated_at=? WHERE key=?").run(randomUUID(),now+LEASE_MS,now,found.key);
   return get(found.key);
  });
 }
 function finish(job,state,{result=null,error=null,now=Date.now()}={}){
  if(!['indexed','needs_ocr','blocked','retry'].includes(state))throw Error('Invalid completion state');
  return atomic(()=>{
   const current=get(job.key);
   if(!current||current.state!=='running'||current.leaseToken!==job.leaseToken||current.candidate.fingerprint!==job.candidate.fingerprint||current.leaseUntil<=now)throw Error('Stale queue lease');
   const next=state==='retry'?(current.attempts>=3?'failed':'retry'):state;
   const wait=next==='retry'?(current.attempts===1?60000:300000):0;
   db.prepare('UPDATE jobs SET state=?,result=?,error=?,next_attempt=?,lease_token=NULL,lease_until=NULL,updated_at=? WHERE key=?').run(next,result===null?null:JSON.stringify(result),error===null?null:String(error).slice(0,500),now+wait,now,job.key);
   return get(job.key);
  });
 }
 function list(state,limit=100){
  if(state!==undefined&&!states.has(state))throw Error('Invalid queue state');
  if(!Number.isInteger(limit)||limit<1||limit>100)throw Error('Invalid queue limit');
  const rows=state===undefined?db.prepare('SELECT * FROM jobs ORDER BY updated_at DESC,key LIMIT ?').all(limit):db.prepare('SELECT * FROM jobs WHERE state=? ORDER BY updated_at DESC,key LIMIT ?').all(state,limit);
  return rows.map(row);
 }
 function stats(){return Object.fromEntries(db.prepare('SELECT state,COUNT(*) AS count FROM jobs GROUP BY state').all().map(r=>[r.state,r.count]));}
 return {get,enqueue,approve,claim,finish,list,stats,close:()=>db.close()};
}
