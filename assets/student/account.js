(()=>{
'use strict';

const CLIENT_ID=
'780073230490-jh8mlkvluhe4bnafrvljcr6v9b7vrbm2.apps.googleusercontent.com';

const keys=[
  'edu-saved',
  'edu-my-subjects',
  'edu-pref'
];

const guestKey='edu-guest-workspace';
const ownerKey='edu-workspace-owner';

let student=null;
let revision=0;
let ready=false;
let syncing=false;
let dirty=false;
let conflict=false;
let timer;
let googleLoader;
let challengeTimer;
let lastSnapshot='';
let busy=false;

function local(key,fallback){
  try{
    return JSON.parse(localStorage.getItem(key))??fallback;
  }catch{return fallback}
}

function store(key,value){
  localStorage.setItem(key,JSON.stringify(value));
}

function snapshot(){
  return {
    saved:local(keys[0],[]),
    subjects:local(keys[1],[]),
    semester:local(keys[2],null)
  };
}

function apply(p){
  store(keys[0],p.saved||[]);
  store(keys[1],p.subjects||[]);
  store(keys[2],p.semester||null);
  lastSnapshot=JSON.stringify(snapshot());
}

function restoreGuest(){
  apply(local(guestKey,{
    saved:[],subjects:[],semester:null
  }));
  localStorage.removeItem(ownerKey);
  localStorage.removeItem(guestKey);
}

async function api(path,body){
  const options={
    credentials:'same-origin',
    cache:'no-store'
  };

  if(body!==undefined){
    options.method='POST';
    options.headers={
      'Content-Type':'application/json'
    };
    options.body=JSON.stringify(body);
  }

  const response=await fetch('/api/'+path,options);
  const result=await response.json();

  if(!response.ok){
    const error=new Error(
      result.error||'Request failed'
    );
    error.status=response.status;
    throw error;
  }

  return result;
}

function message(text){
  const el=document.getElementById('studentMessage');
  if(el)el.textContent=text;
}

function syncLabel(text){
  const el=document.getElementById('studentSync');
  if(el)el.textContent=text;
}

function feedback(text,state='success'){window.eduFeedback?.(text,state);}
function afterReload(text){try{sessionStorage.setItem('edu-action-feedback',text)}catch{}}
async function sync(manual=false){
  if(!student||!ready||syncing||conflict){if(manual)feedback(conflict?'Resolve cloud changes first':syncing?'Sync already in progress':'Sync unavailable',syncing?'processing':'error');return;}

  const preferences=snapshot();
  const serialized=JSON.stringify(preferences);

  if(!manual&&!dirty&&serialized===lastSnapshot)return;

  syncing=true;
  dirty=false;
  syncLabel('Syncing…');
  if(manual)feedback('Syncing…','processing');

  try{
    const result=await api(
      'student?action=preferences',
      {preferences,revision}
    );

    revision=result.revision;
    lastSnapshot=serialized;
    syncLabel('Synced to your account');
    if(manual)feedback('Synced successfully');

  }catch(error){
    dirty=true;
    if(manual)feedback(error.status===409?'Cloud changes detected':'Sync failed. Try again.','error');

    if(error.status===409){
      conflict=true;
      syncLabel('Cloud changes detected');
      message(
        'Another device changed your data. Use Restore cloud data to resolve.'
      );
    }else{
      syncLabel('Sync pending');
    }
  }finally{
    syncing=false;
  }
}

function queueSync(){
  if(!student||!ready)return;
  dirty=true;
  clearTimeout(timer);
  timer=setTimeout(sync,600);
}

window.eduStudentChanged=queueSync;

function loadGoogle(){
  if(window.google?.accounts?.id)
    return Promise.resolve();

  if(!googleLoader){
    googleLoader=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='https://accounts.google.com/gsi/client';
      script.async=true;
      script.onload=()=>{clearTimeout(timeout);resolve();};
      const timeout=setTimeout(()=>{googleLoader=null;script.remove();reject(new Error('Google sign-in timed out. Please retry.'));},15000);
      script.onerror=()=>{
        clearTimeout(timeout);
        googleLoader=null;
        script.remove();
        reject(new Error('Google sign-in unavailable'));
      };
      document.head.append(script);
    });
  }

  return googleLoader;
}

async function mountGoogle(){
  const target=document.getElementById('studentGoogle');
  if(!target||target.dataset.loading==='1'||target.dataset.mounted==='1')return;
  target.dataset.loading='1';
  clearTimeout(challengeTimer);
  target.textContent='Preparing secure sign-in…';
  try{
    const [,challenge]=await Promise.all([loadGoogle(),api('student-auth?action=challenge',{})]);

    if(!target.isConnected)return;

    google.accounts.id.initialize({
      client_id:CLIENT_ID,
      nonce:challenge.nonce,
      ux_mode:'popup',
      use_fedcm_for_button:true,
      auto_select:false,
      callback:async response=>{
        if(busy)return;
        busy=true;
        message('Signing in securely…');

        try{
          await api('student-auth?action=login',{
            credential:response.credential
          });

          afterReload('Signed in successfully');location.reload();
        }catch(error){
          message(error.message);feedback(error.message,'error');
          busy=false;
          delete target.dataset.mounted;
          mountGoogle();
        }
      }
    });

    target.replaceChildren();

    google.accounts.id.renderButton(target,{
      type:'standard',
      theme:document.documentElement.dataset.theme==='dark'
        ?'filled_black':'outline',
      size:'large',
      shape:'pill',
      text:'continue_with',
      logo_alignment:'left',
      width:Math.min(320,Math.floor(target.clientWidth))
    });
    target.dataset.mounted='1';
    challengeTimer=setTimeout(()=>{if(target.isConnected&&!busy){delete target.dataset.mounted;mountGoogle();}},240000);
  }catch(error){
    message(error.message);
    const retry=document.createElement('button');retry.type='button';retry.className='student-guest';retry.textContent='Retry Google sign-in';retry.onclick=mountGoogle;target.replaceChildren(retry);
  }finally{delete target.dataset.loading;}
}

const icons={shield:'M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6z M9 12l2 2 4-4',
  calendar:'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4',
  bookmark:'M6 3h12v18l-6-4-6 4z',
  files:'M7 3h10l4 4v14H7z M17 3v5h4 M3 7v14',
  cloud:'M6 18h13a4 4 0 0 0 0-8 7 7 0 0 0-13-2 5 5 0 0 0 0 10',
  user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21v-2a8 8 0 0 1 16 0v2'
};

function icon(name){
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
}

function tile(title,caption,href,symbol){
  return '<a class="student-tile" href="'+href+'">'+
    icon(symbol)+'<strong>'+title+'</strong>'+
    '<span class="student-chevron">›</span></a>';
}

function button(label,id,danger=false){
  return '<button type="button" class="btn'+
    (danger?' student-danger':'')+
    '" id="'+id+'">'+label+'</button>';
}

async function submissions(){
  const target=document.getElementById('studentSubmissions');
  if(!target)return;

  if(!student){
    target.textContent='Sign in to track your contributions.';
    return;
  }

  try{
    const result=await api('student?action=submissions');

    if(!target.isConnected)return;

    target.replaceChildren();

    if(!result.submissions.length){
      target.textContent='No submissions yet.';
      return;
    }

    for(const item of result.submissions){
      const row=document.createElement('div');
      row.className='student-submission';

      const title=document.createElement('strong');
      title.textContent=item.file_name;

      const detail=document.createElement('p');
      detail.className='student-caption';
      detail.textContent=item.subject+' · Semester '+item.semester;

      const status=document.createElement('span');
      status.className='student-status';
      status.textContent=item.unpublished
        ?'Unpublished':item.status;

      row.append(title,detail,status);
      target.append(row);
    }
  }catch(error){
    target.textContent=error.message;
  }
}

async function logout(){
  if(busy)return;
  if(!await window.eduConfirm({title:'Sign out',message:'Sign out of your student account on this device?',accept:'Sign out'}))return;
  busy=true;

  try{
    await sync();

    if(dirty||conflict||syncing){
      message('Resolve pending sync before signing out.');feedback('Resolve pending sync before signing out.','error');
      return;
    }

    await api('student-auth?action=logout',{});
    restoreGuest();
    window.google?.accounts?.id?.disableAutoSelect();
    afterReload('Signed out successfully');location.reload();
  }catch(error){
    message(error.message);feedback(error.message,'error');
  }finally{
    busy=false;
  }
}

async function restoreCloud(){
  if(syncing||busy)return;

  if(!await window.eduConfirm({title:'Restore cloud data',message:'Replace this device’s academic selections with your cloud data?',accept:'Restore data'}))
    return;

  busy=true;

  try{
    const result=await api('student?action=preferences');

    apply(result.preferences||{
      saved:[],subjects:[],semester:null
    });

    revision=result.revision;
    conflict=false;
    dirty=false;
    afterReload('Cloud data restored');location.reload();
  }catch(error){
    message(error.message);feedback(error.message,'error');
  }finally{
    busy=false;
  }
}

async function deleteAccount(){
  if(busy||syncing)return;

  if(!await window.eduConfirm({title:'Delete account',message:'Your account and cloud preferences will be permanently deleted. Published contributions may remain.',danger:true,accept:'Delete account'}))return;

  busy=true;

  try{
    ready=false;

    await api('student?action=delete',{
      confirm:'DELETE'
    });

    restoreGuest();
    window.google?.accounts?.id?.disableAutoSelect();
    afterReload('Account deleted successfully');location.hash='#home';
    location.reload();

  }catch(error){
    ready=true;
    message(error.message);feedback(error.message,'error');
  }finally{
    busy=false;
  }
}

function render(){
  const root=document.getElementById('studentAccount');
  if(!root)return;
  if(!student&&root.querySelector('#studentGoogle[data-mounted="1"]')&&location.hash==='#account')return;

  root.innerHTML=
    '<div class="student-identity">'+
      '<div class="student-identity-row">'+
        '<div class="student-avatar" id="studentAvatar">'+
          icon('user')+
        '</div>'+
        '<div><div class="student-eyebrow">STUDENT ACCOUNT</div>'+
          '<h2 id="studentName">Welcome, Student</h2>'+
          '<div class="student-caption">Your personal academic space</div>'+
        '</div>'+
      '</div>'+
      (student
        ?'<p class="student-caption" id="studentSync">Cloud account connected</p>'
        :'<div class="student-signin-shell"><div class="student-google" id="studentGoogle" aria-live="polite">Preparing secure sign-in…</div><div class="student-secure">'+icon('shield')+' Secure Google sign-in</div></div>'+
          '<p class="student-caption">Optional account · Free academic access</p>'+
          '<a class="student-guest" href="#home">Continue as guest</a>')+
    '</div>'+
    '<div class="student-eyebrow">PERSONAL WORKSPACE</div>'+
    '<div class="student-grid">'+
      tile('My Semester','Academic space','#my','calendar')+
      tile('Saved Subjects','Your collection','#saved','bookmark')+
      tile('Submissions','Track contributions','#account/submissions','files')+
      tile('Cloud Sync','Across devices','#account/settings','cloud')+
      tile('Privacy & Security','','#account/privacy','shield')+

    '</div>'+
    '<section class="student-panel" id="studentSubmissionPanel">'+
      '<h3>My Submissions</h3>'+
      '<div class="student-caption" id="studentSubmissions">Loading…</div>'+
    '</section>'+
    '<section class="student-panel" id="studentSettings">'+
      '<h3>Privacy &amp; Security</h3>'+
      '<p class="student-caption">Your Google identity and academic preferences are used to provide account features. Your password is never collected by EduLeaf.</p>'+
      (student
        ?'<div class="student-actions">'+
          button('Sync now','studentSyncNow')+
          button('Restore cloud data','studentRestore')+
          button('Sign out','studentLogout')+
          button('Delete account','studentDelete',true)+
          '</div>'
        :'')+
    '</section>'+
    '<p class="student-caption" id="studentMessage" role="status"></p>';

  if(student){
    document.getElementById('studentName').textContent=
      student.name;

    document.getElementById('studentAvatar').textContent=
      student.name.trim().split(/\s+/)
        .slice(0,2).map(x=>x[0]).join('').toUpperCase()||'S';

    document.getElementById('studentSyncNow').onclick=()=>sync(true);
    document.getElementById('studentRestore').onclick=restoreCloud;
    document.getElementById('studentLogout').onclick=logout;
    document.getElementById('studentDelete').onclick=deleteAccount;

    if(conflict)syncLabel('Cloud changes detected');

  }else if(ready){
    mountGoogle();
  }else{
    message('Connecting to account service…');
  }


  const section=location.hash.split('/')[1];
  const submissionPanel=document.getElementById('studentSubmissionPanel');
  const settingsPanel=document.getElementById('studentSettings');

  submissionPanel.hidden=section!=='submissions';
  settingsPanel.hidden=!['settings','privacy'].includes(section);

  if(section==='submissions')submissions();

  if(section==='submissions')
    submissionPanel.scrollIntoView({block:'nearest'});

  if(['settings','privacy'].includes(section))
    settingsPanel.scrollIntoView({block:'nearest'});

}

window.eduRenderAccount=render;

async function initialize(){
  try{
    const result=await api('student-auth?action=session');
    student=result.student||null;

    if(student){
      const owner=local(ownerKey,null);

      const remote=await api(
        'student?action=preferences'
      );

      revision=remote.revision;

      if(owner!==student.id){
        if(owner)restoreGuest();

        store(guestKey,snapshot());

        if(remote.preferences){
          apply(remote.preferences);
        }else{
          apply({
            saved:[],subjects:[],semester:null
          });
        }

        store(ownerKey,student.id);
        location.reload();
        return;
      }

      if(remote.preferences){
        const previous=JSON.stringify(snapshot());
        apply(remote.preferences);

        if(previous!==JSON.stringify(snapshot())){
          location.reload();
          return;
        }
      }

      lastSnapshot=JSON.stringify(snapshot());

    }else if(local(ownerKey,null)){
      restoreGuest();
      location.reload();
      return;
    }

    ready=true;
    if(!student)loadGoogle().catch(()=>{});
    render();

  }catch{
    message('Account service unavailable. Guest browsing remains available.');
  }
}

window.addEventListener('online',()=>{
  if(ready)sync();
  else initialize();
});

setInterval(()=>{
  if(student&&ready&&
     JSON.stringify(snapshot())!==lastSnapshot)
    sync();
},3000);

initialize();

})();
