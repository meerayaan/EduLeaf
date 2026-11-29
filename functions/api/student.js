import {
  studentSession,reply,readJSON,
  COOKIE,cookieBase
} from './_shared/student.js';

function validKeys(value){
  return Array.isArray(value)&&
    value.length<=300&&
    value.every(k=>typeof k==='string'&&k.length<=1500);
}

export async function onRequest({request,env}){
  const url=new URL(request.url);
  const action=url.searchParams.get('action');
  const q=(sql,...args)=>env.DB.prepare(sql).bind(...args);

  if(!env.DB)return reply({error:'Unavailable'},503);

  if(request.method==='POST'&&
     request.headers.get('Origin')!==url.origin)
    return reply({error:'Invalid origin'},403);

  try{
    const student=await studentSession(request,env);
    if(!student)return reply({error:'Sign in required'},401);

    if(action==='preferences'&&request.method==='GET'){
      const row=await q(
        'SELECT preferences,revision FROM student_preferences WHERE student_id=?',
        student.id
      ).first();

      return reply({
        preferences:row?JSON.parse(row.preferences):null,
        revision:row?.revision||0
      });
    }

    if(action==='preferences'&&request.method==='POST'){
      let body;
      try{
        body=await readJSON(request,262144);
      }catch{
        return reply({error:'Invalid preferences'},400);
      }

      const p=body?.preferences;
      const revision=body?.revision;

      if(!p||
        !Number.isSafeInteger(revision)||revision<0||
        !validKeys(p.saved)||
        !validKeys(p.subjects)||
        !(p.semester===null||
          (['2024','2025','2026'].includes(p.semester?.batch)&&
           /^[1-8]$/.test(String(p.semester?.semester)))))
        return reply({error:'Invalid preferences'},400);

      const preferences=JSON.stringify({
        saved:p.saved,
        subjects:p.subjects,
        semester:p.semester
      });

      if(preferences.length>250000)
        return reply({error:'Too many saved subjects'},413);

      const result=await q(`
        INSERT INTO student_preferences
        (student_id,preferences,revision)
        SELECT ?,?,1
        WHERE ?=0 OR EXISTS(
          SELECT 1 FROM student_preferences
          WHERE student_id=?
        )
        ON CONFLICT(student_id) DO UPDATE SET
        preferences=excluded.preferences,
        revision=student_preferences.revision+1
        WHERE student_preferences.revision=?
        RETURNING revision
      `,student.id,preferences,revision,
        student.id,revision).first();

      if(!result)
        return reply({error:'Cloud data changed. Reload before syncing.'},409);

      return reply({ok:true,revision:result.revision});
    }

    if(action==='submissions'&&request.method==='GET'){
      const rows=await q(`
        SELECT id,subject,batch,semester,
        material_type,file_name,status,unpublished
        FROM submissions
        WHERE student_id=? AND deleting=0
        ORDER BY id DESC LIMIT 100
      `,student.id).all();

      return reply({submissions:rows.results});
    }

    if(action==='delete'&&request.method==='POST'){
      let body;
      try{body=await readJSON(request,1024)}
      catch{return reply({error:'Invalid request'},400)}

      if(body?.confirm!=='DELETE')
        return reply({error:'Confirmation required'},400);

      await env.DB.batch([
        q('UPDATE submissions SET student_id=NULL WHERE student_id=?',student.id),
        q('DELETE FROM student_sessions WHERE student_id=?',student.id),
        q('DELETE FROM student_preferences WHERE student_id=?',student.id),
        q('DELETE FROM community_requests WHERE student_id=?',student.id),
        q('DELETE FROM students WHERE id=?',student.id)
      ]);

      return reply({ok:true},200,[
        COOKIE+'='+cookieBase+'; Max-Age=0'
      ]);
    }

    return reply({error:'Invalid action'},400);

  }catch{
    return reply({error:'Student service unavailable'},500);
  }
}
