import {
  COOKIE,cookieBase,now,randomToken,hash,getCookie,
  studentSession,reply,readJSON,verifyGoogle
} from './_shared/student.js';

const NONCE='__Host-eduleaf_student_nonce';

export async function onRequest({request,env}){
  const url=new URL(request.url);
  const action=url.searchParams.get('action');
  const publicEnabled=env.STUDENT_SIGNIN_MODE==='public';
  if(['challenge','login'].includes(action)&&(env.STUDENT_SIGNIN_MODE==='disabled'||(!publicEnabled&&!env.STUDENT_TEST_EMAIL?.trim())))
    return reply({error:'Student sign-in is coming soon'},503);

  const q=(sql,...args)=>env.DB.prepare(sql).bind(...args);

  if(!env.DB)return reply({error:'Service unavailable'},503);

  if(request.method==='POST'&&
     request.headers.get('Origin')!==url.origin)
    return reply({error:'Invalid origin'},403);

  try{
    if(action==='session'&&request.method==='GET'){
      const student=await studentSession(request,env);
      return reply({authenticated:!!student,student});
    }

    if(['challenge','login'].includes(action)&&
       request.method==='POST'){

      const ip=request.headers.get('CF-Connecting-IP');
      if(!ip)return reply({error:'Invalid client'},403);

      const client=await hash('student-auth:'+ip);
      const window=Math.floor(now()/900);

      const limit=await q(`
        INSERT INTO student_login_limits
        (client_hash,window_start,attempts)
        VALUES (?,?,1)
        ON CONFLICT(client_hash,window_start)
        DO UPDATE SET attempts=attempts+1
        WHERE attempts<20
        RETURNING attempts
      `,client,window).first();

      if(!limit)return reply({
        error:'Please try again later'
      },429);

      if(limit.attempts===1)
        await q(
          'DELETE FROM student_login_limits WHERE window_start<?',
          window-96
        ).run();
    }

    if(action==='challenge'&&request.method==='POST'){
      const nonce=randomToken();
      await env.DB.batch([
        q('DELETE FROM student_challenges WHERE expires_at<=?',now()),
        q('INSERT INTO student_challenges(nonce_hash,expires_at) VALUES (?,?)',
          await hash(nonce),now()+300)
      ]);

      return reply({nonce},200,[
        NONCE+'='+nonce+cookieBase+'; Max-Age=300'
      ]);
    }

    if(action==='login'&&request.method==='POST'){
      const nonce=getCookie(request,NONCE);
      const clearNonce=NONCE+'='+cookieBase+'; Max-Age=0';

      if(!/^[a-f0-9]{64}$/.test(nonce))
        return reply({error:'Restart sign-in'},400);

      let student;
      try{
        const body=await readJSON(request);
        student=await verifyGoogle(body.credential,nonce,env.STUDENT_TEST_EMAIL,publicEnabled);
        const consumed=await q(
          'DELETE FROM student_challenges WHERE nonce_hash=? AND expires_at>? RETURNING nonce_hash',
          await hash(nonce),now()
        ).first();

        if(!consumed)throw new Error('Expired challenge');

      }catch{
        return reply({
          error:'Google sign-in could not be verified'
        },401,[clearNonce]);
      }

      const time=now();
      const token=randomToken();
      const ttl=604800;
      const previous=getCookie(request,COOKIE);

      const operations=[
        q(`INSERT INTO students(id,name,created_at,updated_at)
          VALUES (?,?,?,?)
          ON CONFLICT(id) DO UPDATE SET
          name=excluded.name,updated_at=excluded.updated_at`,
          student.id,student.name,time,time),
        q('DELETE FROM student_sessions WHERE expires_at<=?',time),
        q(`INSERT INTO student_sessions
          (token_hash,student_id,expires_at) VALUES (?,?,?)`,
          await hash(token),student.id,time+ttl)
      ];

      if(/^[a-f0-9]{64}$/.test(previous))
        operations.push(q(
          'DELETE FROM student_sessions WHERE token_hash=?',
          await hash(previous)
        ));

      await env.DB.batch(operations);

      return reply({authenticated:true,student},200,[
        COOKIE+'='+token+cookieBase+'; Max-Age='+ttl,
        clearNonce
      ]);
    }

    if(action==='logout'&&request.method==='POST'){
      const token=getCookie(request,COOKIE);

      if(/^[a-f0-9]{64}$/.test(token))
        await q(
          'DELETE FROM student_sessions WHERE token_hash=?',
          await hash(token)
        ).run();

      return reply({ok:true},200,[
        COOKIE+'='+cookieBase+'; Max-Age=0'
      ]);
    }

    return reply({error:'Invalid action'},400);

  }catch{
    return reply({error:'Student service unavailable'},500);
  }
}
