const form=document.getElementById('welcome-form');
const input=document.getElementById('welcome-name');
const button=document.getElementById('welcome-submit');
const error=document.getElementById('welcome-notice');

let token='';
let placeholderProfile=0;

async function boot(){
  try{
    const response=await fetch('/api/bootstrap',{credentials:'same-origin'});
    if(!response.ok)return;
    const data=await response.json();
    token=data.token||'';
    const profiles=data.profiles||[];
    if(!profiles.length)return;
    let remembered=1;
    try{remembered=Number(localStorage.getItem('allen-active-profile'))||profiles[0].id;}catch{}
    const active=profiles.find(profile=>profile.id===remembered)||profiles[0];
    // Only skip the welcome screen when the student using this device already
    // has a name; otherwise the placeholder profile asks for it here.
    if(active.memory?.onboarded&&active.name&&active.name!=='Explorador'){
      try{localStorage.setItem('allen-named','1');}catch{}
      location.replace('/');
      return;
    }
    placeholderProfile=active.id;
  }catch{}
}

form.addEventListener('submit',async event=>{
  event.preventDefault();
  const name=input.value.trim();
  error.textContent='';
  if(!name){error.textContent='Escribe tu nombre para continuar.';input.focus();return;}
  button.disabled=true;
  try{
    const response=await fetch(placeholderProfile?`/api/profiles/${placeholderProfile}`:'/api/profiles',{
      method:placeholderProfile?'PUT':'POST',
      credentials:'same-origin',
      headers:{'Content-Type':'application/json','X-Allen-Token':token},
      body:JSON.stringify({name,level:'Premedia',avatar:'🐵'})
    });
    if(!response.ok)throw new Error('No pudimos guardar tu nombre. Inténtalo otra vez.');
    const saved=await response.json();
    try{
      localStorage.setItem('allen-active-profile',String(saved.id||placeholderProfile));
      localStorage.setItem('allen-named','1');
    }catch{}
    location.replace('/');
  }catch(cause){
    error.textContent=cause.message;
    button.disabled=false;
    input.focus();
  }
});

input.addEventListener('input',()=>{error.textContent='';});
boot();
input.focus();
