import {platformSettings} from './_shared/platform.js';
import {
  fingerprint,
  duplicateError
} from './_shared/fingerprint.js';

export async function onRequest({request:r,env:e}) {
 const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
 if(!e.DB||!e.FILES||!e.ADMIN_SECRET)return reply({error:'Admin unavailable'},503);
 const cookieName = '__Host-eduleaf_admin=';
 const token = (r.headers.get('Cookie') || '')
   .split(';').map(x => x.trim())
   .find(x => x.startsWith(cookieName))
   ?.slice(cookieName.length) || '';

 if (!/^[a-f0-9]{64}$/.test(token))
   return reply({error:'Authentication required'},401);

 const encoder = new TextEncoder();

 const sessionKey = await crypto.subtle.importKey(
   'raw', encoder.encode(e.ADMIN_SECRET),
   {name:'HMAC',hash:'SHA-256'},
   false,['sign']
 );

 const digest = await crypto.subtle.sign(
   'HMAC',sessionKey,encoder.encode(token)
 );

 const tokenHash = Array.from(
   new Uint8Array(digest),
   b => b.toString(16).padStart(2,'0')
 ).join('');

 const now = Math.floor(Date.now()/1000);

 try {
   const session = await e.DB.prepare(
     'SELECT token_hash FROM admin_sessions WHERE token_hash=? AND expires_at>?'
   ).bind(tokenHash,now).first();

   if (!session)
     return reply({error:'Session expired. Sign in again.'},401);
 } catch {
   return reply({error:'Authentication unavailable'},503);
 }

 const u=new URL(r.url), a=u.searchParams.get('action')||'list', id=Number(u.searchParams.get('id'));
 const q=(sql,...args)=>e.DB.prepare(sql).bind(...args);
 const log=(action,id,details='')=>q('INSERT INTO admin_activity(action,submission_id,details) VALUES(?,?,?)',action,id,details);
 const max=10485760;
 async function form(){let n=0, chunks=[];if(!r.body)fail('Missing body');const reader=r.body.getReader();while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>max+65536){await reader.cancel();fail('Request too large',413)}chunks.push(value)}return new Response(new Blob(chunks),{headers:{'Content-Type':r.headers.get('Content-Type')||''}}).formData()}
 async function metadata(f){const get=(k,n=200)=>String(f.get(k)||'').trim().slice(0,n);const b=get('batch'),s=Number(get('semester')),c=get('category'),sub=get('subject'),t=get('type');if(!['2024','2025','2026'].includes(b)||!Number.isInteger(s)||s<1||s>8||!['Study Notes','Previous Year Question Papers','Solved Papers','Important Questions','Other'].includes(t))fail('Invalid details');const res=await fetch(new URL('/courses.json',u));if(!res.ok)fail('Catalogue unavailable',503);const courses=await res.json(),groups={MAJOR:'Major',MINOR:'Minor',MULTIDISCIPLINARY:'MDC',ABILITY:'AEC',SKILL:'SEC',VALUE:'VAC'};if(!courses.some(x=>x.batch===b&&Number(x.semester.startsWith('Ist')?'1':x.semester.match(/^\d+/)?.[0])===s&&(groups[x.category.split(' ')[0]]||'Other')===c&&x.name+' | '+x.code===sub))fail('Invalid course selection');return [b,s,c,sub,t,get('details',1000),get('contributor',100)]}
 async function file(f){const x=f.get('file');if(!(x instanceof File)||!x.size||x.size>max)fail('Choose a file up to 10 MB');const ext=x.name.split('.').pop().toLowerCase(),sig={pdf:[37,80,68,70,45],jpg:[255,216,255],jpeg:[255,216,255],png:[137,80,78,71,13,10,26,10],docx:[80,75,3,4]}[ext];const bytes=await x.arrayBuffer(),v=new Uint8Array(bytes);if(!Array.isArray(sig)||!sig.every((b,i)=>v[i]===b))fail('Invalid file format');return {key:'pending/'+crypto.randomUUID()+'.'+ext,name:x.name.replace(/[\\/\x00-\x1f]/g,'_').slice(0,200),size:x.size,bytes,hash:await fingerprint(bytes)}}
 try{
 if(r.method==='GET'&&a==='list'){const page=Math.max(1,Math.min(100000,Number(u.searchParams.get('page'))||1));const search=(u.searchParams.get('search')||'').slice(0,200),status=u.searchParams.get('status')||'';const where="WHERE (?='' OR instr(lower(subject||' '||file_name||' '||batch||' '||coalesce(contributor,'')||' '||category||' '||semester||' '||material_type),lower(?))>0) AND (?='' OR CASE WHEN deleting=1 THEN 'deleting' WHEN unpublished=1 THEN 'unpublished' ELSE status END=?) AND (?='' OR batch=?) AND (?='' OR CAST(semester AS TEXT)=?) AND (?='' OR category=?) AND (?='' OR material_type=?) AND (?='' OR instr(lower(subject),lower(?))>0)";
const batch=u.searchParams.get('batch')||'';
const semester=u.searchParams.get('semester')||'';
const category=u.searchParams.get('category')||'';
const type=u.searchParams.get('type')||'';
const subject=(u.searchParams.get('subject')||'').slice(0,200);

if(batch&&!['2024','2025','2026'].includes(batch))
  fail('Invalid batch');

if(semester&&!/^[1-8]$/.test(semester))
  fail('Invalid semester');

if(category&&!['Major','Minor','MDC','AEC','SEC','VAC','Other'].includes(category))
  fail('Invalid category');

if(type&&!['Study Notes','Previous Year Question Papers','Solved Papers','Important Questions','Other'].includes(type))
  fail('Invalid material type');

const args=[
  search,search,status,status,
  batch,batch,
  semester,semester,
  category,category,
  type,type,
  subject,subject
];
const [rows,count,stats]=await Promise.all([q('SELECT * FROM submissions '+where+' ORDER BY id DESC LIMIT 25 OFFSET ?',...args,(page-1)*25).all(),q('SELECT count(*) n FROM submissions '+where,...args).first(),q("SELECT count(*) total,coalesce(sum(file_size),0) bytes, count(CASE WHEN status='pending' AND unpublished=0 AND deleting=0 THEN 1 END) pending,count(CASE WHEN status='approved' THEN 1 END) approved,count(CASE WHEN unpublished=1 AND deleting=0 THEN 1 END) unpublished FROM submissions").first()]);return reply({ok:true,submissions:rows.results,count:count.n,stats})}

 if(r.method==='GET'&&a==='overview'){
   const [stats,visitors,recent,activity,settings]=await Promise.all([
     q(`SELECT
       COUNT(*) total,
       COALESCE(SUM(file_size),0) bytes,
       COUNT(CASE WHEN status='pending'
         AND unpublished=0 AND deleting=0 THEN 1 END) pending,
       COUNT(CASE WHEN status='approved'
         AND unpublished=0 AND deleting=0 THEN 1 END) approved,
       COUNT(CASE WHEN status='rejected'
         AND deleting=0 THEN 1 END) rejected,
       COUNT(CASE WHEN unpublished=1
         AND deleting=0 THEN 1 END) unpublished
       FROM submissions`).first(),

     q('SELECT COUNT(*) total FROM site_visitors').first(),

     q(`SELECT id,subject,batch,semester,
       material_type,status,unpublished,deleting
       FROM submissions ORDER BY id DESC LIMIT 5`).all(),

     q(`SELECT id,action,submission_id,created_at
       FROM admin_activity ORDER BY id DESC LIMIT 5`).all(),

     q("SELECT value FROM admin_settings WHERE key='public_uploads'").first()
   ]);

   return reply({
     ok:true,
     stats,
     visitors:Number(visitors?.total||0),
     recent:recent.results,
     activity:activity.results,
     uploadsEnabled:
       (await platformSettings(e)).uploads &&
       !(await platformSettings(e)).maintenance,
     databaseConnected:true
   });
 }
 if(r.method==='GET'&&a==='activity')return reply({ok:true,activity:(await q('SELECT * FROM admin_activity ORDER BY id DESC LIMIT 100').all()).results});
 if(r.method==='POST'&&r.headers.get('Origin')!==u.origin)fail('Invalid origin',403);
 if(a==='community'&&r.method==='GET'){
 const status=u.searchParams.get('status')||'';
 if(!['','pending','fulfilled','closed'].includes(status))fail('Invalid status');
 const page=Number(u.searchParams.get('page')||1);
 if(!Number.isSafeInteger(page)||page<1||page>10000)fail('Invalid page');
 const [rows,stats,count]=await Promise.all([
 q("SELECT id,kind,batch,semester,category,subject,material_type,details,status,created_at,updated_at FROM community_requests WHERE (?='' OR status=?) ORDER BY created_at DESC,id DESC LIMIT 25 OFFSET ?",status,status,(page-1)*25).all(),
 q("SELECT COUNT(*) total,COUNT(CASE WHEN status='pending' THEN 1 END) pending,COUNT(CASE WHEN status='fulfilled' THEN 1 END) fulfilled,COUNT(CASE WHEN kind='issue' THEN 1 END) issues FROM community_requests").first(),
 q("SELECT COUNT(*) n FROM community_requests WHERE (?='' OR status=?)",status,status).first()
 ]);
 return reply({ok:true,requests:rows.results,stats,count:count.n});
 }
 if(a==='community'&&r.method==='POST'){
 const f=await form(),rid=String(f.get('id')||''),status=String(f.get('status')||'');
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(rid)||!['fulfilled','closed'].includes(status))fail('Invalid request');
 const result=await e.DB.batch([
 q("UPDATE community_requests SET status=?,updated_at=? WHERE id=? AND status='pending' AND (?='closed' OR kind='request')",status,now,rid,status),
 q("INSERT INTO admin_activity(action,details) SELECT ?,? WHERE changes()>0",'community_'+status,rid)
 ]);
 if(!result[0].meta.changes)fail('Pending request not found',404);
 return reply({ok:true});
 }
 if(a==='notifications'&&r.method==='GET')return reply({notifications:(await q('SELECT * FROM notifications ORDER BY id DESC LIMIT 100').all()).results});
 if(a==='notifications'&&r.method==='POST'){const f=await form(),op=String(f.get('op')||''),nid=Number(f.get('id'));if(op==='delete'){if(!Number.isSafeInteger(nid)||nid<1)fail('Invalid ID');await q('DELETE FROM notifications WHERE id=?',nid).run();return reply({ok:true})}const kind=String(f.get('kind')||''),title=String(f.get('title')||'').trim(),body=String(f.get('body')||'').trim(),days=Number(f.get('days'));const duration={syllabus:15,feature:30,announcement:30,maintenance:days}[kind];if(!['syllabus','feature','announcement','maintenance'].includes(kind)||!Number.isInteger(duration)||duration<1||duration>365||!title||title.length>120||!body||body.length>1000)fail('Invalid notification');if(op==='edit'){if(!Number.isSafeInteger(nid)||nid<1)fail('Invalid ID');const result=await q("UPDATE notifications SET kind=?,title=?,body=?,expires_at=datetime('now',?) WHERE id=? AND submission_id IS NULL",kind,title,body,'+'+duration+' days',nid).run();if(!result.meta.changes)fail('Manual notification not found',404)}else if(op==='publish'){await q("INSERT INTO notifications(kind,title,body,expires_at) VALUES(?,?,?,datetime('now',?))",kind,title,body,'+'+duration+' days').run()}else fail('Invalid action');return reply({ok:true})}

 if(a==='platform'&&r.method==='GET'){
   return reply({
     ok:true,
     settings:await platformSettings(e)
   });
 }

 if(a==='platform'&&r.method==='POST'){
   const f=await form();

   const keys={
     maintenance:'maintenance',
     notes:'notes_enabled',
     pyq:'pyq_enabled',
     requests:'requests_enabled',
     announcement:'announcement_enabled'
   };

   const statements=[];

   for(const [field,key] of Object.entries(keys)){
     const value=String(f.get(field)||'');

     if(!['true','false'].includes(value))
       fail('Invalid platform setting');

     statements.push(q(
       'INSERT INTO admin_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
       key,value
     ));
   }

   const title=String(f.get('title')||'').trim();
   const message=String(f.get('message')||'').trim();

   if(title.length>120||message.length>1000)
     fail('Announcement too long');

   if(f.get('announcement')==='true'&&(!title||!message))
     fail('Enter announcement title and message');

   for(const [key,value] of [
     ['announcement_title',title],
     ['announcement_message',message]
   ]){
     statements.push(q(
       'INSERT INTO admin_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
       key,value
     ));
   }

   statements.push(log('platform_settings',null));

   await e.DB.batch(statements);

   return reply({ok:true});
 }

 if(a==='settings'&&r.method==='GET'){const row=await q("SELECT value FROM admin_settings WHERE key='public_uploads'").first();return reply({ok:true,enabled:row?.value==='true',environmentEnabled:e.UPLOADS_ENABLED==='true'})}
 if(a==='settings'&&r.method==='POST'){const value=u.searchParams.get('enabled');if(!['true','false'].includes(value))fail('Invalid setting');await e.DB.batch([q("INSERT INTO admin_settings(key,value) VALUES('public_uploads',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",value),log('public_uploads',null,value)]);return reply({ok:true})}
 if(a==='upload'&&r.method==='POST'){const f=await form(),m=await metadata(f),x=await file(f);if(f.get('permission')!=='on')fail('Confirm permission');await e.FILES.put(x.key,x.bytes);let result;try{result=await q("INSERT INTO submissions(batch,semester,category,subject,material_type,description,contributor,file_name,file_key,file_size,file_hash,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,'pending')",...m,x.name,x.key,x.size,x.hash).run()}catch(err){await e.FILES.delete(x.key).catch(()=>{});throw err}await log(a,result.meta.last_row_id).run().catch(()=>{});return reply({ok:true,id:result.meta.last_row_id},201)}
 if(!Number.isSafeInteger(id)||id<1)fail('Invalid ID');const row=await q('SELECT * FROM submissions WHERE id=?',id).first();if(!row)fail('Not found',404);
 if(a==='download'&&r.method==='GET'){if(row.deleting||!row.file_key)fail('Unavailable',404);const bytes=await e.FILES.get(row.file_key,'arrayBuffer');if(!bytes)fail('File missing',404);return new Response(bytes,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})}
 if(r.method!=='POST')fail('Method not allowed',405);
 if(a==='delete'){const lock=await q("UPDATE submissions SET deleting=1,status='rejected',unpublished=0 WHERE id=? AND file_key IS ?",id,row.file_key).run();if(!lock.meta.changes)fail('File changed; refresh',409);if(row.file_key)await e.FILES.delete(row.file_key);await e.DB.batch([q('DELETE FROM submissions WHERE id=? AND deleting=1',id),log(a,id,row.file_name)]);return reply({ok:true})}
 if(row.deleting)fail('Deletion pending; retry delete',409);
 if(a==='edit'){const f=await form(),m=await metadata(f);const name=String(f.get('file_name')||'').trim();if(!name||name.length>200||/[\\/\x00-\x1f]/.test(name)||name.split('.').pop().toLowerCase()!==row.file_name.split('.').pop().toLowerCase())fail('Invalid filename or extension changed');const result=await q('UPDATE submissions SET batch=?,semester=?,category=?,subject=?,material_type=?,description=?,contributor=?,file_name=? WHERE id=? AND deleting=0 AND file_key IS ?',...m,name,id,row.file_key).run();if(!result.meta.changes)fail('Conflict',409)}
 else if(a==='replace'){const f=await form();if(f.get('permission')!=='on')fail('Confirm permission');const x=await file(f);await e.FILES.put(x.key,x.bytes);let result;try{result=await q("UPDATE submissions SET file_key=?,file_name=?,file_size=?,file_hash=?,status='pending',unpublished=0 WHERE id=? AND deleting=0 AND file_key IS ?",x.key,x.name,x.size,x.hash,id,row.file_key).run()}catch(err){await e.FILES.delete(x.key).catch(()=>{});throw err}if(!result.meta.changes){await e.FILES.delete(x.key);fail('Conflict',409)}if(row.file_key)try{await e.FILES.delete(row.file_key)}catch{await log('cleanup_required',id,row.file_key).run().catch(()=>{});return reply({ok:true,warning:'Replacement saved; old storage cleanup required'})}}
 else {const transitions={approve:['pending',0,'approved',0],reject:['pending',0,'rejected',0],unpublish:['approved',0,'pending',1],republish:['pending',1,'approved',0],restore:['rejected',0,'pending',0]};const t=transitions[a];if(!t)fail('Invalid action');const result=await q('UPDATE submissions SET status=?,unpublished=? WHERE id=? AND deleting=0 AND status=? AND unpublished=?',t[2],t[3],id,t[0],t[1]).run();if(!result.meta.changes)fail('Status changed; refresh',409)}
 await log(a,id).run().catch(()=>{});return reply({ok:true});
 }catch(err){
 if(duplicateError(err))
   return reply({
     error:'Identical material already exists for this course and material type.'
   },409);

 return reply({error:err.status?err.message:'Admin request failed; refresh before retrying'},err.status||500)}
}
