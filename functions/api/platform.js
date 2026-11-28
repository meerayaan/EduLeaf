
import {platformSettings} from './_shared/platform.js';

export async function onRequest({request,env}){
  const reply=(body,status=200)=>Response.json(body,{
    status,
    headers:{
      'Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff'
    }
  });

  if(request.method!=='GET')
    return reply({error:'Method not allowed'},405);

  try{
    return reply(await platformSettings(env));
  }catch{
    return reply({error:'Settings unavailable'},503);
  }
}
