import {studentSession,readJSON,reply,hash,randomToken,getCookie,now} from './_shared/student.js';
import {platformSettings} from './_shared/platform.js';
const cookie='__Host-eduleaf_community';
const types=['Study Notes','Previous Year Question Papers','Solved Papers','Important Questions','Other'];
const groups={MAJOR:'Major',MINOR:'Minor',MULTIDISCIPLINARY:'MDC',ABILITY:'AEC',SKILL:'SEC',VALUE:'VAC'};
export async function onRequest({request:r,env:e}){
 if(!e.DB||!e.ADMIN_SECRET)return reply({error:'Community unavailable'},503);
 const u=new URL(r.url);
 try{
  const settings=await platformSettings(e);
  if(settings.maintenance)return reply({error:'Maintenance in progress'},503);
  const student=await studentSession(r,e);
  let token=getCookie(r,cookie);
  const existing=/^[a-f0-9]{64}$/.test(token);
  if(!existing)token=randomToken();
  const owner=await hash(student?'student:'+student.id:'guest:'+token);
  const q=(sql,...args)=>e.DB.prepare(sql).bind(...args);
  if(r.method==='GET'){
   if(!student&&!existing)return reply({requests:[],contributions:[]});
   const rows=await q('SELECT id,kind,batch,semester,category,subject,material_type,details,status,created_at,updated_at FROM community_requests WHERE owner_hash=? ORDER BY created_at DESC LIMIT 100',owner).all();
   const contributions=student?(await q("SELECT id,subject,material_type,CASE WHEN unpublished=1 THEN 'unpublished' ELSE status END AS status,created_at FROM submissions WHERE student_id=? AND deleting=0 ORDER BY id DESC LIMIT 100",student.id).all()).results:[];
   return reply({requests:rows.results,contributions});
  }
  if(r.method!=='POST')return reply({error:'Method not allowed'},405);
  if(r.headers.get('Origin')!==u.origin)return reply({error:'Invalid origin'},403);
  const ip=r.headers.get('CF-Connecting-IP');
  if(!ip)return reply({error:'Unable to verify request'},403);
  const client=await hash(e.ADMIN_SECRET+':community:'+ip);
  const window=Math.floor(now()/3600);
  const limit=await q('INSERT INTO community_limits(client_hash,window_start,attempts) VALUES(?,?,1) ON CONFLICT(client_hash,window_start) DO UPDATE SET attempts=attempts+1 RETURNING attempts',client,window).first();
  if(limit.attempts>5)return reply({error:'Too many requests. Try again later.'},429);
  await q('DELETE FROM community_limits WHERE window_start<?',window-48).run();
  let f;try{f=await readJSON(r,8192)}catch{return reply({error:'Invalid request'},400)}
  if(!f||typeof f!=='object'||Array.isArray(f))return reply({error:'Invalid request'},400);
  const str=(k)=>typeof f[k]==='string'?f[k].trim():'';
  const captcha=str('cf-turnstile-response');
  if(!e.TURNSTILE_SECRET_KEY)return reply({error:'Security verification unavailable'},503);
  if(!captcha||captcha.length>2048)return reply({error:'Security verification required'},403);
  const verify=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:e.TURNSTILE_SECRET_KEY,response:captcha,remoteip:ip})});
  if(!verify.ok)return reply({error:'Security verification unavailable'},503);
  const check=await verify.json();
  if(!check.success||check.hostname!==u.hostname||check.action!=='community')return reply({error:'Security verification failed'},403);
  const kind=str('kind'),details=str('details');
  if(!['request','issue'].includes(kind)||details.length>1000||(kind==='issue'&&details.length<10))return reply({error:'Invalid details'},400);
  let b='',s='',c='',subject='',type='';
  if(kind==='request'){
   if(!settings.requests)return reply({error:'Requests are disabled'},503);
   b=str('batch');s=str('semester');c=str('category');subject=str('subject');type=str('type');
   if(!['2024','2025','2026'].includes(b)||! /^[1-8]$/.test(s)||!types.includes(type)||subject.length>300)return reply({error:'Invalid course'},400);
   const res=await fetch(new URL('/courses.json',u));
   if(!res.ok)return reply({error:'Catalogue unavailable'},503);
   const courses=await res.json();
   if(!courses.some(x=>x.batch===b&&(x.semester.startsWith('Ist')?'1':x.semester.match(/^\d+/)?.[0])===s&&(groups[x.category.split(' ')[0]]||'Other')===c&&x.name+' | '+x.code===subject))return reply({error:'Invalid course'},400);
  }
  const id=crypto.randomUUID(),time=now();
  const result=await q('INSERT OR IGNORE INTO community_requests(id,owner_hash,student_id,kind,batch,semester,category,subject,material_type,details,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',id,owner,student?.id||null,kind,b,s,c,subject,type,details,time,time).run();
  const cookies=!student&&!existing?[cookie+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=31536000']:[];
  return reply({ok:true,message:result.meta.changes?'Submitted for review.':'A pending request already exists.'},202,cookies);
 }catch{return reply({error:'Community temporarily unavailable'},503)}
}
