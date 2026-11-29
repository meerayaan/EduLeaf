'use strict';
(()=>{
 const host=document.getElementById('communityItems'),status=document.getElementById('communityStatus'),filter=document.getElementById('communityFilter'),summary=document.getElementById('communityStats');
 let page=1,serial=0;
 const prev=document.getElementById('communityPrev'),next=document.getElementById('communityNext');
 async function load(){
 const current=++serial;status.textContent='Loading…';prev.disabled=next.disabled=true;
 try{
 const r=await fetch('/api/admin?action=community&page='+page+'&status='+encodeURIComponent(filter.value),{cache:'no-store'}),data=await r.json();
 if(current!==serial)return;
 if(!r.ok)throw Error(data.error||'Unable to load');
 summary.replaceChildren();host.replaceChildren();
 for(const [key,label] of [['total','Total requests and issues'],['pending','Pending'],['fulfilled','Fulfilled'],['issues','Reported issues']]){
 const card=document.createElement('article'),n=document.createElement('strong'),s=document.createElement('small');n.textContent=data.stats[key];s.textContent=label;card.append(n,s);summary.append(card);}
 for(const item of data.requests){
 const card=document.createElement('article');card.className='panel';
 const h=document.createElement('h3');h.textContent=item.kind==='issue'?'Reported issue':item.subject;
 const meta=document.createElement('p');meta.textContent=[item.batch,item.semester?'Semester '+item.semester:'',item.category,item.material_type,item.status].filter(Boolean).join(' · ');
 const detail=document.createElement('p');detail.textContent=item.details;card.append(h,meta,detail);
 if(item.status==='pending')for(const state of (item.kind==='issue'?['closed']:['fulfilled','closed'])){
 const b=document.createElement('button');b.className='secondary';b.textContent=state==='fulfilled'?'Mark fulfilled':'Close';b.onclick=async()=>{if(!await window.eduConfirm({title:'Update community request',message:'Mark this item '+state+'?',context:'ADMIN WORKSPACE'}))return;b.disabled=true;try{const form=new FormData();form.set('id',item.id);form.set('status',state);const r=await fetch('/api/admin?action=community',{method:'POST',body:form});const result=await r.json();if(!r.ok)throw Error(result.error);await load()}catch(e){status.textContent=e.message||'Update failed';b.disabled=false}};card.append(b);}
 host.append(card);}
 status.textContent=data.count?data.count+' matching items':'No community items yet.';
 prev.disabled=page<=1;next.disabled=page*25>=data.count;
 }catch(e){if(current===serial){host.replaceChildren();summary.replaceChildren();status.textContent=e.message||'Unable to load';}}
 }
 document.querySelector('[data-view="community"]').addEventListener('click',()=>{page=1;load()});
 filter.addEventListener('change',()=>{page=1;load()});
 prev.onclick=()=>{if(page>1){page--;load()}};
 next.onclick=()=>{page++;load()};
})();
