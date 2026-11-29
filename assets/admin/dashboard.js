
'use strict';const $=id=>document.getElementById(id);let secret='',session=0,page=1,count=0,busy=false,courses=null,editAction='',editId;const types=['Study Notes','Previous Year Question Papers','Solved Papers','Important Questions','Other'];const groups={MAJOR:'Major',MINOR:'Minor',MULTIDISCIPLINARY:'MDC',ABILITY:'AEC',SKILL:'SEC',VALUE:'VAC'};const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n};const btn=(text,fn,cls='secondary')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b};async function api(action,id,body,params={}){const u=new URL('/api/admin',location.origin);u.searchParams.set('action',action);if(id!=null)u.searchParams.set('id',id);for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);const res=await fetch(u,{method:body!==undefined?'POST':'GET',body,cache:'no-store',credentials:'same-origin',redirect:'error'});if(res.status===401){location.replace('/admin/login.html');throw Error('Session expired')}if(!res.ok){let d;try{d=await res.json()}catch{}throw Error(d?.error||'HTTP '+res.status)}return res}async function load(){const s=session;const d=await(await api('list',null,undefined,{page,search:$('search').value,status:$('filter').value,
batch:$('filterBatch').value,
semester:$('filterSemester').value,
category:$('filterCategory').value,
type:$('filterType').value,
subject:$('filterSubject').value})).json();if(s!==session)return;count=d.count;
$('resultCount').textContent=
  count.toLocaleString()+
  (count===1?' material found':' materials found');
 selected.clear(); visible=d.submissions; syncSelection();await loadAdvancedOverview(s);if(s!==session)return;$('items').replaceChildren();for(const x of d.submissions)render(x);if(!d.submissions.length)$('items').append(el('p','No materials found'));$('page').textContent=`Page ${page} / ${Math.max(1,Math.ceil(count/25))}`;$('prev').disabled=page<=1;$('next').disabled=page*25>=count}async function run(fn){if(busy)return;busy=true;const s=session;try{await fn()}catch(e){if(s===session)$('message').textContent=e.message}finally{busy=false}}function render(x){const a=el('article'),status=x.deleting?'deleting':x.unpublished?'unpublished':x.status;a.classList.add('material-card');
a.dataset.status=status;
a.append(el('p',status,'tag'),el('h3',x.subject),el('p',`${x.batch} · Semester ${x.semester} · ${x.category}`),el('p',x.material_type),el('p',x.file_name),el('p',x.description||''),el('small',`#${x.id} · ${x.contributor||'Anonymous'}`));const row=el('div','','row');const act=(name,label,cls)=>row.append(btn(label,()=>run(async()=>{if(!await premiumConfirm(
  label+' #'+x.id+'?',
  name==='delete'
))return;const d=await(await api(name,x.id,null)).json();await load();$('message').textContent=d.warning||label+' completed';}),cls));if(!x.deleting){
if(/\.(pdf|png|jpe?g)$/i.test(x.file_name)){
  row.append(btn('Preview',()=>run(()=>previewFile(x))));
}
row.append(btn('Download',()=>run(async()=>{const s=session,b=await(await api('download',x.id)).blob();if(s!==session)return;const u=URL.createObjectURL(b),l=el('a');l.href=u;l.download=x.file_name;document.body.append(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),10000)})),btn('Edit',()=>run(()=>editor('edit',x))),btn('Replace',()=>run(()=>editor('replace',x))));if(status==='pending'){act('approve','Approve');act('reject','Reject','danger')}if(status==='approved')act('unpublish','Unpublish');if(status==='unpublished')act('republish','Republish');if(status==='rejected')act('restore','Restore to pending')}act('delete',x.deleting?'Retry permanent deletion':'Permanently delete','danger');const check=el('input');check.type='checkbox';check.setAttribute('aria-label','Select submission '+x.id);check.dataset.selection=String(x.id);check.onchange=()=>{if(check.checked)selected.add(x.id);else selected.delete(x.id);syncSelection()};const label=el('label','Select #'+x.id+' ');label.prepend(check);a.prepend(label);a.append(row);$('items').append(a)}function field(name,label,tag='input',value='',options=[]){const l=el('label',label),n=el(tag);n.name=name;if(tag==='select'){for(const v of options){const o=el('option',v);o.value=v;n.append(o)}}n.value=value;l.append(n);$('fields').append(l);return n}async function editor(action,x={}){const s=session;editAction=action;editId=x.id;$('fields').replaceChildren();$('editMessage').textContent='';$('editorTitle').textContent=action==='upload'?'Upload material':action==='edit'?'Edit details':'Replace file (returns to pending)';if(action!=='replace'){if(!courses){const r=await fetch('/courses.json');if(!r.ok)throw Error('Catalogue unavailable');courses=await r.json()}if(s!==session)return;const b=field('batch','Batch','select',x.batch||'2026',['2024','2025','2026']),sem=field('semester','Semester','select',String(x.semester||1),['1','2','3','4','5','6','7','8']),cat=field('category','Category','select',x.category||'Major',['Major','Minor','MDC','AEC','SEC','VAC','Other']),sub=field('subject','Subject','select');function update(){sub.replaceChildren();const vals=new Set(courses.filter(c=>c.batch===b.value&&Number(c.semester.startsWith('Ist')?'1':c.semester.match(/^\d+/)?.[0])===Number(sem.value)&&(groups[c.category.split(' ')[0]]||'Other')===cat.value).map(c=>c.name+' | '+c.code));for(const v of [...vals].sort()){const o=el('option',v);o.value=v;sub.append(o)}}b.onchange=sem.onchange=cat.onchange=update;update();if(x.subject)sub.value=x.subject;sub.required=true;field('type','Material type','select',x.material_type||types[0],types);field('details','Description','textarea',x.description||'').maxLength=1000;field('contributor','Contributor','input',x.contributor||'').maxLength=100;if(action==='edit')field('file_name','Filename','input',x.file_name).required=true}if(action!=='edit'){const f=field('file','File (max 10 MB)');f.type='file';f.accept='.pdf,.jpg,.jpeg,.png,.docx';f.required=true;const p=field('permission','I have permission to share this file');p.type='checkbox';p.required=true;p.value='on'}$('editor').showModal()}$('editForm').onsubmit=async ev=>{ev.preventDefault();if(busy)return;busy=true;const s=session;$('save').disabled=true;try{
const payload=new FormData(ev.target);
const d=editAction==='edit'
  ?await(await api(editAction,editId,payload)).json()
  :await uploadWithProgress(editAction,editId,payload);
if(s!==session)return;$('editor').close();await load();$('message').textContent=d.warning||'Saved successfully'}catch(e){if(s===session)$('editMessage').textContent=e.message}finally{
  busy=false;
  $('save').disabled=false;
  $('cancel').disabled=false;
  $('uploadProgress').hidden=true;
}};$('cancel').onclick=()=>$('editor').close();
async function initializeDashboard(){
  try {
    const response = await fetch(
      '/api/admin-auth?action=session',
      {credentials:'same-origin',cache:'no-store'}
    );

    if(response.status===401){
      location.replace('/admin/login.html');
      return;
    }

    if(!response.ok)
      throw Error('Authentication service unavailable');

    await load();
    await loadSettings();await loadPlatform();

    $('login').hidden=true;
    $('dashboard').hidden=false;
    $('logout').hidden=false;
    document.body.classList.add('authenticated');
  } catch(error){
    $('loginMessage').textContent=error.message;
  }
}

$('loginForm').onsubmit=e=>{
  e.preventDefault();
  location.replace('/admin/login.html');
};

$('logout').onclick=async()=>{
  try{
    const response=await fetch(
      '/api/admin-auth?action=logout',{
        method:'POST',
        credentials:'same-origin'
      }
    );

    if(!response.ok)
      throw Error('Logout failed. Please retry.');

    location.replace('/admin/login.html');
  }catch(error){
    $('message').textContent=error.message;
  }
};

window.addEventListener('DOMContentLoaded',
  initializeDashboard);
window.addEventListener('pageshow',event=>{
  if(event.persisted) location.reload();
});

$('refresh').onclick=async()=>{
  const button=$('refresh');

  if(button.dataset.refreshing==='true')return;

  button.dataset.refreshing='true';
  button.disabled=true;
  button.classList.add('is-refreshing');
  button.setAttribute('aria-busy','true');

  try{
    await Promise.all([
      run(async()=>{
        await load();
        await loadSettings();
      }),
      new Promise(resolve=>setTimeout(resolve,650))
    ]);
  }finally{
    button.classList.remove('is-refreshing');
    button.removeAttribute('aria-busy');
    delete button.dataset.refreshing;
    button.disabled=false;
  }
};$('apply').onclick=()=>run(async()=>{page=1;await load()});$('prev').onclick=()=>run(async()=>{if(page>1)page--;await load()});$('next').onclick=()=>run(async()=>{if(page*25<count)page++;await load()});$('upload').onclick=()=>run(()=>editor('upload'));$('activity').onclick=()=>run(async()=>{const d=await(await api('activity')).json();$('message').textContent=d.activity.map(x=>`${x.created_at} · ${x.action} · #${x.submission_id} ${x.details||''}`).join('\n')||'No activity yet'});

const selected=new Set();let visible=[],uploadSetting=null;
function syncSelection(){ $('selectedCount').textContent=selected.size+' selected';$('bulkRun').disabled=!selected.size;for(const c of $('items').querySelectorAll('[data-selection]'))c.checked=selected.has(Number(c.dataset.selection)); }
$('selectAll').onclick=()=>{if(busy)return;visible.forEach(x=>selected.add(x.id));syncSelection()};
$('clearAll').onclick=()=>{if(busy)return;selected.clear();syncSelection()};
async function loadSettings(){const s=session;$('toggleUploads').disabled=true;try{const d=await(await api('settings')).json();if(s!==session)return;uploadSetting=d.enabled;$('uploadState').textContent=d.environmentEnabled?(d.enabled?'ON — public uploads allowed':'OFF — public uploads paused'):'OFF — Cloudflare emergency switch disabled (dashboard setting '+(d.enabled?'ON':'OFF')+')';$('toggleUploads').textContent=d.enabled?'Turn public uploads OFF':'Turn public uploads ON';$('toggleUploads').disabled=false}catch(e){if(s===session)$('uploadState').textContent='Setting unavailable: '+e.message}}
$('toggleUploads').onclick=()=>run(async()=>{const s=session;const next=!uploadSetting;if(!await premiumConfirm(
  'Turn public uploads '+(next?'ON':'OFF')+'?'
))return;await api('settings',null,null,{enabled:String(next)});if(s!==session)return;await loadSettings();});
$('bulkRun').onclick=()=>run(async()=>{const s=session,action=$('bulkAction').value,items=visible.filter(x=>selected.has(x.id));if(!items.length)return;const status=x=>x.deleting?'deleting':x.unpublished?'unpublished':x.status;const allowed={approve:'pending',reject:'pending',unpublish:'approved',republish:'unpublished',restore:'rejected'};const eligible=items.filter(x=>action==='delete'||status(x)===allowed[action]);if(!eligible.length){$('message').textContent='No eligible files selected';return}
if(!await premiumConfirm(
  action.toUpperCase()+' '+eligible.length+' file(s)?\n'+
  eligible.map(x=>'#'+x.id+' '+x.file_name).join('\n'),
  action==='delete'
))return;
let ok=0,failed=[];for(const x of eligible){if(s!==session)return;try{await api(action,x.id,null);ok++}catch(e){failed.push('#'+x.id+': '+e.message)}}if(s!==session)return;const report=`${ok} succeeded · ${failed.length} failed · ${items.length-eligible.length} skipped`+(failed.length?'\n'+failed.join('\n'):'');try{await load();if(!visible.length&&page>1){page--;await load()}}catch(e){if(s===session)$('message').textContent=report+'\nRefresh failed: '+e.message;return}if(s===session)$('message').textContent=report});

window.addEventListener('DOMContentLoaded',()=>{const dlg=$('noticeAdmin'),f=$('noticeForm'),status=$('noticeAdminStatus');async function refreshNotices(){const current=session;const d=await(await api('notifications')).json();if(current!==session)return;const list=$('noticeAdminList');list.replaceChildren();
const active=x=>
  Date.parse(
    x.expires_at.replace(' ','T')+'Z'
  )>Date.now();

const activeCount=d.notifications.filter(active).length;

$('noticeSummary').replaceChildren(
  el('span',activeCount+' active'),
  el('span',(d.notifications.length-activeCount)+' expired')
);

const state=$('noticeStatusFilter').value;
const kind=$('noticeTypeFilter').value;

const filtered=d.notifications.filter(x=>
  (!kind||x.kind===kind)&&
  (!state||(state==='active'?active(x):!active(x)))
);

if(!filtered.length)
  list.append(el('p','No matching notifications'));

for(const x of filtered){
  const a=el('article','','notice-management-card');

  const tag=el(
    'span',
    active(x)?'Active':'Expired',
    'notice-state'
  );

  tag.dataset.active=String(active(x));

  a.append(tag);
a.append(el('strong',x.title),el('p',x.body),el('small',x.kind+' · expires '+x.expires_at));if(x.submission_id==null)a.append(btn('Edit',()=>{f.elements.id.value=x.id;f.elements.kind.value=x.kind;f.elements.title.value=x.title;f.elements.body.value=x.body;f.elements.days.value=Math.max(1,Math.min(365,Math.ceil((Date.parse(x.expires_at.replace(' ','T')+'Z')-Date.now())/86400000)));f.scrollIntoView()}));a.append(btn('Delete',async()=>{if(!await premiumConfirm('Delete notification?'))return;try{const b=new FormData();b.set('op','delete');b.set('id',x.id);await api('notifications',null,b);await refreshNotices()}catch(e){status.textContent=e.message}},'danger'));list.append(a)}}
for(const id of [
  'noticeStatusFilter','noticeTypeFilter'
]){
  $(id).onchange=async()=>{
    try{
      await refreshNotices();
    }catch(error){
      status.textContent=error.message;
    }
  };
}

$('manageNotices').onclick=async()=>{f.reset();status.textContent='';dlg.showModal();try{await refreshNotices()}catch(e){status.textContent=e.message}};$('noticeAdminClose').onclick=()=>dlg.close();f.onsubmit=async e=>{e.preventDefault();const b=new FormData(f);b.set('op',b.get('id')?'edit':'publish');try{await api('notifications',null,b);f.reset();status.textContent='Saved';await refreshNotices()}catch(e){status.textContent=e.message}};});


/* Advanced dashboard statistics */

async function loadAdvancedOverview(activeSession){
  try{
    const d=await(await api('overview')).json();

    if(activeSession!==session)return;

    const health=$('systemHealth');
    health.dataset.state='online';

    $('databaseHealth').textContent='Database connected';

    $('communityHealth').textContent=
      d.uploadsEnabled?'Uploads ON':'Uploads OFF';

    $('communityHealth').dataset.enabled=
      String(d.uploadsEnabled);

    const metrics=[
      ['visitors','Unique visitors',d.visitors],
      ['total','Total materials',d.stats.total],
      ['pending','Pending',d.stats.pending],
      ['approved','Approved',d.stats.approved],
      ['rejected','Rejected',d.stats.rejected],
      ['unpublished','Unpublished',d.stats.unpublished]
    ];

    const paths={
      visitors:'<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M17 4a3 3 0 0 1 0 6m2 4a6 6 0 0 1 3 5"/>',
      total:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
      pending:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      approved:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
      rejected:'<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
      unpublished:'<path d="M4 4l16 16M3 12s3-7 9-7 9 7 9 7-3 7-9 7-9-7-9-7Z"/>'
    };

    const stats=$('stats');
    stats.replaceChildren();

    for(const [key,label,value] of metrics){
      const card=el('article');
      card.dataset.metric=key;

      const icon=el('div','','royal-stat-icon');

      icon.innerHTML=
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
        paths[key]+'</svg>';

      card.append(
        icon,
        el('small',label),
        el('strong',Number(value).toLocaleString())
      );

      stats.append(card);
    }

    const storage=el('article','','storage-summary');

    const bytes=Number(d.stats.bytes);

    storage.append(
      el('small','Material storage'),
      el('strong',(bytes/1048576).toFixed(2)+' MB'),
      el('p','Recorded file size across stored materials')
    );

    stats.append(storage);

    const submissions=$('recentSubmissions');
    submissions.replaceChildren();

    for(const x of d.recent){
      const item=el('div','','feed-item');
      const info=el('div','','feed-copy');

      info.append(
        el('strong',x.subject),
        el('small',
          x.batch+' · Semester '+x.semester+
          ' · '+x.material_type)
      );

      const status=x.deleting?'deleting':
        x.unpublished?'unpublished':x.status;

      const tag=el('span',status,'feed-status');
      tag.dataset.status=status;

      item.append(info,tag);
      submissions.append(item);
    }

    if(!d.recent.length){
      submissions.append(
        el('p','No recent submissions','feed-empty')
      );
    }

    const activity=$('recentActivity');
    activity.replaceChildren();

    for(const x of d.activity){
      const item=el('div','','feed-item');
      const info=el('div','','feed-copy');

      const title=String(x.action).replaceAll('_',' ');

      info.append(
        el('strong',title),
        el('small',
          x.submission_id?
          'Material #'+x.submission_id:
          'System activity')
      );

      const date=new Date(
        String(x.created_at).replace(' ','T')+'Z'
      );

      const time=Number.isNaN(date.getTime())?
        String(x.created_at):
        date.toLocaleString('en-IN',{
          day:'numeric',month:'short',
          hour:'numeric',minute:'2-digit'
        });

      item.append(info,el('small',time,'feed-time'));
      activity.append(item);
    }

    if(!d.activity.length){
      activity.append(
        el('p','No recent activity','feed-empty')
      );
    }

  }catch(error){
    if(activeSession!==session)return;

    $('systemHealth').dataset.state='error';
    $('databaseHealth').textContent='Overview unavailable';
    $('communityHealth').textContent='Status unknown';

    $('stats').replaceChildren(
      el('p','Statistics unavailable. Refresh to retry.','feed-empty')
    );

    $('recentSubmissions').textContent='Unavailable';
    $('recentActivity').textContent='Unavailable';
  }
}

$('viewRecent').addEventListener('click',()=>{
  document.querySelector('[data-view="library"]').click();
});

$('viewActivity').addEventListener('click',()=>{
  document.querySelector('[data-view="activity"]').click();
});


/* Advanced material filters */

$('resetFilters').onclick=()=>{
  if(busy)return;

  for(const id of [
    'filterBatch','filterSemester',
    'filterCategory','filterType',
    'filterSubject','search'
  ]) $(id).value='';

  const pending=document.querySelector(
    '[data-view="submissions"].active'
  );

  $('filter').value=pending?'pending':'';

  $('apply').click();
};

for(const id of [
  'filterBatch','filterSemester',
  'filterCategory','filterType','filter'
]){
  $(id).addEventListener('change',()=>{
    $('apply').click();
  });
}

for(const id of ['filterSubject','search']){
  $(id).addEventListener('keydown',event=>{
    if(event.key==='Enter'){
      event.preventDefault();
      $('apply').click();
    }
  });
}

/* Premium asynchronous confirmation */

function premiumConfirm(message,danger=false){
  const dialog=$('premiumConfirm');
  const accept=$('confirmAccept');
  const cancel=$('confirmCancel');
  const input=$('confirmDeleteInput');

  if(dialog.open)return Promise.resolve(false);

  $('confirmTitle').textContent=
    danger?'Permanent deletion':'Confirm action';

  $('confirmText').textContent=message;

  $('confirmSymbol').dataset.danger=String(danger);

  $('confirmDeleteLabel').hidden=!danger;

  input.value='';
  accept.disabled=danger;
  accept.className=danger?'danger':'';

  accept.textContent=danger?'Delete permanently':'Confirm';

  input.oninput=()=>{
    accept.disabled=danger&&input.value!=='DELETE';
  };

  return new Promise(resolve=>{
    let approved=false;

    dialog.addEventListener('close',()=>{
      input.value='';
      resolve(approved);
    },{once:true});

    accept.onclick=()=>{
      if(danger&&input.value!=='DELETE')return;
      approved=true;
      dialog.close();
    };

    cancel.onclick=()=>dialog.close();

    dialog.showModal();
    cancel.focus();
  });
}


/* Real upload progress */

function uploadWithProgress(action,id,body){
  return new Promise((resolve,reject)=>{
    const url=new URL('/api/admin',location.origin);

    url.searchParams.set('action',action);

    if(id!=null)url.searchParams.set('id',id);

    const xhr=new XMLHttpRequest();

    $('uploadProgress').hidden=false;
    $('progressBar').value=0;
    $('progressPercent').textContent='0%';
    $('progressStatus').textContent='Uploading...';
    $('cancel').disabled=true;

    xhr.open('POST',url.href);
    xhr.timeout=180000;
    xhr.responseType='json';

    xhr.upload.onprogress=event=>{
      if(!event.lengthComputable)return;

      const percent=Math.min(
        100,Math.round(event.loaded/event.total*100)
      );

      $('progressBar').value=percent;
      $('progressPercent').textContent=percent+'%';

      if(percent===100){
        $('progressStatus').textContent=
          'Processing securely...';
      }
    };

    xhr.onload=()=>{
      if(xhr.status===401){
        location.replace('/admin/login.html');
        reject(Error('Session expired'));
        return;
      }

      if(xhr.status>=200&&xhr.status<300&&xhr.response?.ok){
        resolve(xhr.response);
      }else{
        reject(Error(
          xhr.response?.error||
          'Upload failed. HTTP '+xhr.status
        ));
      }
    };

    xhr.onerror=()=>reject(
      Error('Connection interrupted. Refresh before retrying.')
    );

    xhr.ontimeout=()=>reject(
      Error('Request timed out. Check materials before retrying.')
    );

    xhr.onabort=()=>reject(Error('Upload cancelled'));

    xhr.send(body);
  });
}

$('editor').addEventListener('cancel',event=>{
  if(busy)event.preventDefault();
});

/* Authenticated file preview */

let previewURL=null;

function clearPreview(){
  $('previewContent').replaceChildren();

  if(previewURL){
    URL.revokeObjectURL(previewURL);
    previewURL=null;
  }

  $('previewDownload').disabled=true;
  $('previewDownload').onclick=null;
}

$('closePreview').onclick=()=>{
  $('filePreview').close();
};

$('filePreview').addEventListener('close',clearPreview);

async function previewFile(x){
  clearPreview();

  const dialog=$('filePreview');

  $('previewName').textContent=x.file_name;
  $('previewMessage').textContent='Loading file...';

  dialog.showModal();

  try{
    const response=await api('download',x.id);
    const bytes=await response.arrayBuffer();

    if(!dialog.open)return;

    const ext=x.file_name.split('.').pop().toLowerCase();

    const mime={
      pdf:'application/pdf',
      png:'image/png',
      jpg:'image/jpeg',
      jpeg:'image/jpeg'
    }[ext];

    if(!mime)throw Error('Preview format not supported');

    previewURL=URL.createObjectURL(
      new Blob([bytes],{type:mime})
    );

    if(ext==='pdf'){
      const frame=document.createElement('iframe');

      frame.title='Isolated PDF preview';
      frame.setAttribute('sandbox','');
      frame.referrerPolicy='no-referrer';
      frame.src=previewURL;

      $('previewContent').append(frame);

      $('previewMessage').textContent=
        'If your browser cannot display this PDF, use Download original.';
    }else{
      const img=document.createElement('img');

      img.alt='Uploaded material preview';
      img.src=previewURL;

      $('previewContent').append(img);
      $('previewMessage').textContent='';
    }

    $('previewDownload').disabled=false;

    $('previewDownload').onclick=()=>{
      if(!previewURL)return;

      const link=document.createElement('a');
      link.href=previewURL;
      link.download=x.file_name;

      document.body.append(link);
      link.click();
      link.remove();
    };

  }catch(error){
    $('previewMessage').textContent=error.message;
  }
}


/* Website Control Centre */

async function loadPlatform(){
  const form=$('platformForm');
  $('savePlatform').disabled=true;

  try{
    const d=await(await api('platform')).json();
    const settings=d.settings;

    for(const name of [
      'maintenance','notes','pyq',
      'requests','announcement'
    ]){
      form.elements[name].checked=settings[name];
    }

    form.elements.title.value=settings.title;
    form.elements.message.value=settings.message;

    $('platformStatus').textContent=
      settings.maintenance?'Maintenance mode':'Operational';

    $('platformStatus').dataset.maintenance=
      String(settings.maintenance);

    $('savePlatform').disabled=false;
    $('platformMessage').textContent='';

  }catch(error){
    $('platformStatus').textContent='Unavailable';
    $('platformMessage').textContent=error.message;
  }
}

$('platformForm').onsubmit=event=>{
  event.preventDefault();

  run(async()=>{
    const form=event.target;

    if(!await premiumConfirm(
      'Apply these settings to the website?'
    ))return;

    const body=new FormData(form);

    for(const name of [
      'maintenance','notes','pyq',
      'requests','announcement'
    ]){
      body.set(name,String(form.elements[name].checked));
    }

    $('savePlatform').disabled=true;

    try{
      await api('platform',null,body);
      await loadPlatform();
      $('platformMessage').textContent='Settings saved';
    }catch(error){
      $('platformMessage').textContent=error.message;
      $('savePlatform').disabled=false;
    }
  });
};

document.querySelector(
  '[data-view="settings"]'
).addEventListener('click',loadPlatform);
