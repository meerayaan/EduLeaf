export const CLIENT_ID =
  '780073230490-jh8mlkvluhe4bnafrvljcr6v9b7vrbm2.apps.googleusercontent.com';

export const COOKIE = '__Host-eduleaf_student';

export const cookieBase =
  '; Path=/; Secure; HttpOnly; SameSite=Strict';

export const now = () => Math.floor(Date.now()/1000);

export function randomToken(){
  return Array.from(
    crypto.getRandomValues(new Uint8Array(32)),
    b=>b.toString(16).padStart(2,'0')
  ).join('');
}

export async function hash(value){
  const bytes=await crypto.subtle.digest(
    'SHA-256',new TextEncoder().encode(value)
  );
  return Array.from(new Uint8Array(bytes),
    b=>b.toString(16).padStart(2,'0')).join('');
}

export function getCookie(request,name){
  return (request.headers.get('Cookie')||'')
    .split(';').map(x=>x.trim())
    .find(x=>x.startsWith(name+'='))
    ?.slice(name.length+1)||'';
}

export async function studentSession(request,env){
  const token=getCookie(request,COOKIE);
  if(!/^[a-f0-9]{64}$/.test(token))return null;

  return env.DB.prepare(`
    SELECT students.id,students.name
    FROM student_sessions
    JOIN students ON students.id=student_sessions.student_id
    WHERE token_hash=? AND expires_at>?
  `).bind(await hash(token),now()).first();
}

export function reply(data,status=200,cookies=[]){
  const headers=new Headers({
    'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff'
  });
  for(const cookie of cookies)
    headers.append('Set-Cookie',cookie);
  return Response.json(data,{status,headers});
}

export async function readJSON(request,max=16384){
  const reader=request.body?.getReader();
  if(!reader)throw new Error('Missing body');
  const chunks=[];
  let size=0;
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>max){
      await reader.cancel();
      throw new Error('Body too large');
    }
    chunks.push(value);
  }
  return JSON.parse(await new Blob(chunks).text());
}

function decode(value){
  return Uint8Array.from(
    atob(value.replace(/-/g,'+').replace(/_/g,'/')),
    c=>c.charCodeAt(0)
  );
}

export async function verifyGoogle(token,nonce,allowedEmail,publicEnabled=false){
  if(typeof token!=='string'||token.length>12000)
    throw new Error('Invalid credential');

  const parts=token.split('.');
  if(parts.length!==3)throw new Error('Invalid credential');

  const decoder=new TextDecoder();
  const header=JSON.parse(decoder.decode(decode(parts[0])));
  const claims=JSON.parse(decoder.decode(decode(parts[1])));

  if(header.alg!=='RS256'||typeof header.kid!=='string')
    throw new Error('Invalid signature');

  const response=await fetch(
    'https://www.googleapis.com/oauth2/v3/certs'
  );
  if(!response.ok)throw new Error('Google unavailable');

  const jwks=await response.json();
  const jwk=jwks.keys.find(k=>
    k.kid===header.kid&&k.kty==='RSA'
  );
  if(!jwk)throw new Error('Unknown signing key');

  const key=await crypto.subtle.importKey(
    'jwk',jwk,
    {name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},
    false,['verify']
  );

  const valid=await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',key,decode(parts[2]),
    new TextEncoder().encode(parts[0]+'.'+parts[1])
  );

  const time=now();

  if(!valid||
    !['accounts.google.com','https://accounts.google.com']
      .includes(claims.iss)||
    claims.aud!==CLIENT_ID||
    (claims.azp&&claims.azp!==CLIENT_ID)||
    !Number.isFinite(claims.exp)||claims.exp<=time||
    !Number.isFinite(claims.iat)||claims.iat>time+60||
    claims.iat<time-600||
    claims.nonce!==nonce||
    claims.email_verified!==true||
    typeof claims.sub!=='string'||
    !claims.sub||claims.sub.length>255
  )throw new Error('Invalid Google identity');

  if(!publicEnabled&&(!allowedEmail||typeof claims.email!=='string'||claims.email.toLowerCase()!==allowedEmail.trim().toLowerCase()))throw new Error('Account not enabled for testing');

  return {
    id:claims.sub,
    name:String(claims.name||'Student').slice(0,100)
  };
}
