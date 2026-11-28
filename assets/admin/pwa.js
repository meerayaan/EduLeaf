'use strict';

(()=>{
  let installPrompt=null;
  let registration=null;

  const standalone=()=>(
    matchMedia('(display-mode: standalone)').matches||
    navigator.standalone===true
  );

  const panel=document.createElement('div');
  panel.className='admin-pwa-panel';

  const install=document.createElement('button');
  install.type='button';
  install.className='admin-pwa-button';
  install.textContent='Install Admin App';
  install.hidden=standalone();

  const status=document.createElement('small');
  status.className='admin-pwa-status';
  status.setAttribute('role','status');

  const update=document.createElement('button');
  update.type='button';
  update.className='admin-pwa-button';
  update.textContent='Update available';
  update.hidden=true;

  panel.append(install,update,status);

  const sidebar=document.getElementById('sidebar');

  if(sidebar){
    sidebar.append(panel);
  }else{
    document.body.append(panel);
  }

  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();
    installPrompt=event;
    install.hidden=false;
  });

  install.onclick=async()=>{
    if(installPrompt){
      try{
        const prompt=installPrompt;
        installPrompt=null;

        await prompt.prompt();

        const result=await prompt.userChoice;

        if(result.outcome==='accepted'){
          install.hidden=true;
          status.textContent='';
        }
      }catch{
        status.textContent='Installation unavailable.';
      }
    }else{
      status.textContent=
        'Open your browser menu and select Install app or Add to Home screen.';
    }
  };

  window.addEventListener('appinstalled',()=>{
    installPrompt=null;
    install.hidden=true;
    status.textContent='';
  });

  function connection(){
    document.body.classList.toggle(
      'admin-offline',!navigator.onLine
    );

    if(!navigator.onLine){
      status.textContent='No internet connection';
    }else if(status.textContent==='No internet connection'){
      status.textContent='';
    }
  }

  window.addEventListener('online',connection);
  window.addEventListener('offline',connection);

  connection();

  if(!('serviceWorker' in navigator))return;

  let updating=false;

  navigator.serviceWorker.addEventListener(
    'controllerchange',()=>{
      if(updating)location.reload();
    }
  );

  update.onclick=()=>{
    if(!registration?.waiting)return;

    if(!window.confirm(
      'Reload to update? Unsaved changes will be lost.'
    ))return;

    updating=true;

    registration.waiting.postMessage('ACTIVATE_UPDATE');
  };

  function checkWaiting(){
    update.hidden=!registration?.waiting;
  }

  navigator.serviceWorker.register(
    '/admin/sw.js',
    {
      scope:'/admin/',
      updateViaCache:'none'
    }
  ).then(reg=>{
    registration=reg;

    checkWaiting();

    reg.addEventListener('updatefound',()=>{
      const worker=reg.installing;

      worker?.addEventListener('statechange',()=>{
        if(worker.state==='installed')
          checkWaiting();
      });
    });

    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden)
        reg.update().catch(()=>{});
    });

  }).catch(()=>{
    status.textContent='App installation service unavailable.';
  });
})();
