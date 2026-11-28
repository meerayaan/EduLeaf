
export async function platformSettings(env){
  const {results}=await env.DB.prepare(
    'SELECT key,value FROM admin_settings'
  ).all();

  const s=Object.fromEntries(
    results.map(x=>[x.key,x.value])
  );

  return {
    maintenance:s.maintenance==='true',
    notes:s.notes_enabled!=='false',
    pyq:s.pyq_enabled!=='false',
    requests:s.requests_enabled!=='false',
    uploads:s.public_uploads==='true'
      &&env.UPLOADS_ENABLED==='true',
    announcement:s.announcement_enabled==='true',
    title:s.announcement_title||'',
    message:s.announcement_message||''
  };
}

export function materialEnabled(s,type){
  if(s.maintenance)return false;

  if(type==='Study Notes')return s.notes;

  if([
    'Previous Year Question Papers',
    'Solved Papers'
  ].includes(type))return s.pyq;

  return true;
}
