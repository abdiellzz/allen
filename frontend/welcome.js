import {cloudSync} from './cloud-sync.js';

const form=document.getElementById('welcome-form');
const input=document.getElementById('welcome-name');
const button=document.getElementById('welcome-submit');
const error=document.getElementById('welcome-notice');

let token='';
let placeholderProfile=0;

async function boot(){
  try{
    const accessToken=await cloudSync.getAccessToken();
    const headers=accessToken?{Authorization:`Bearer ${accessToken}`} : {};
    const response=await fetch('/api/bootstrap',{credentials:'same-origin',headers});
    if(!response.ok)return;
    const data=await response.json();
    token=data.token||'';
    const profiles=data.profiles||[];
    placeholderProfile=profiles.length?profiles[0].id:0;
    // Deleting the profile leaves the old name in the field otherwise.
    const remembered=Number(localStorage.getItem('allen-active-profile')||0);
    if(remembered&&!profiles.some(profile=>profile.id===remembered))input.value='';
  }catch{}
}

form.addEventListener('submit',async event=>{
  event.preventDefault();
  const name=input.value.trim();
  error.textContent='';
  if(!name){error.textContent='Escribe tu nombre para continuar.';input.focus();return;}
  button.disabled=true;
  try{
    const accessToken=await cloudSync.getAccessToken();
    const response=await fetch(placeholderProfile?`/api/profiles/${placeholderProfile}`:'/api/profiles',{
      method:placeholderProfile?'PUT':'POST',
      credentials:'same-origin',
      headers:{'Content-Type':'application/json','X-Allen-Token':token,...(accessToken?{Authorization:`Bearer ${accessToken}`}:{})},
      body:JSON.stringify({name,level:'Premedia',avatar:'🐵'})
    });
    if(!response.ok)throw new Error('No pudimos guardar tu nombre. Inténtalo otra vez.');
    const saved=await response.json();
    try{
      localStorage.setItem('allen-active-profile',String(saved.id||placeholderProfile));
      sessionStorage.setItem('allen-just-named','1');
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
