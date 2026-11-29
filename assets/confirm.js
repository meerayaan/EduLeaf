(()=>{'use strict';
window.eduConfirm=({title='Confirm action',message='',danger=false,typed=danger,accept=danger?'Delete permanently':'Confirm',context='ACCOUNT SECURITY'}={})=>{
 if(document.querySelector('.edu-confirm[open]'))return Promise.resolve(false);
 const d=document.createElement('dialog');d.className='edu-confirm';d.setAttribute('aria-labelledby','edu-confirm-title');d.setAttribute('aria-describedby','edu-confirm-message');
 d.innerHTML='<div class="ec-head"><span class="ec-symbol" aria-hidden="true"></span><div><small class="ec-brand"></small><h2 id="edu-confirm-title"></h2></div><button type="button" class="ec-close" aria-label="Close">×</button></div><p id="edu-confirm-message"></p><label class="ec-label">Type DELETE to confirm<input autocomplete="off" spellcheck="false" autocapitalize="characters" placeholder="DELETE"></label><div class="ec-actions"><button type="button" class="ec-cancel">Cancel</button><button type="button" class="ec-accept"></button></div>';
 const q=s=>d.querySelector(s),input=q('input'),ok=q('.ec-accept'),cancel=q('.ec-cancel');
 q('.ec-brand').textContent='EDULEAF · '+context;q('h2').textContent=title;q('p').textContent=message;q('.ec-symbol').innerHTML=danger?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6zM9 12l2 2 4-4"/></svg>';
 q('.ec-label').hidden=!typed;ok.textContent=accept;ok.disabled=typed;d.dataset.danger=String(danger);
 input.addEventListener('input',()=>{ok.disabled=typed&&input.value!=='DELETE'});
 return new Promise(resolve=>{let approved=false;const previous=document.activeElement;d.addEventListener('close',()=>{d.remove();previous?.focus?.();resolve(approved)},{once:true});ok.onclick=()=>{if(typed&&input.value!=='DELETE')return;approved=true;d.close()};cancel.onclick=q('.ec-close').onclick=()=>d.close();document.body.append(d);try{d.showModal();cancel.focus()}catch{d.remove();resolve(false)}});
};
})();