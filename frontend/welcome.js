const form=document.getElementById('welcome-form');
const input=document.getElementById('welcome-name');
const button=document.getElementById('welcome-submit');
const error=document.getElementById('welcome-notice');

let token='';

async function boot(){
  try{
    const response=await fetch('/api/bootstrap',{credentials:'same-origin'});
    if(!response.ok)return;
    const data=await response.json();
    token=data.token||'';
    // An entrusted name means this device is already set up: go to the app.
    if(data.profiles?.some(profile=>profile.memory?.onboarded)){
      try{localStorage.setItem('allen-named','1');}catch{}
      location.replace('/');
    }
  }catch{}
}

form.addEventListener('submit',async event=>{
  event.preventDefault();
  const name=input.value.trim();
  error.textContent='';
  if(!name){error.textContent='Escribe tu nombre para continuar.';input.focus();return;}
  button.disabled=true;
  try{
    const response=await fetch('/api/profiles',{
      method:'POST',
      credentials:'same-origin',
      headers:{'Content-Type':'application/json','X-Allen-Token':token},
      body:JSON.stringify({name,level:'Premedia',avatar:'🐵'})
    });
    if(!response.ok)throw new Error('No pudimos guardar tu nombre. Inténtalo otra vez.');
    try{
      localStorage.setItem('allen-active-profile',String((await response.json()).id));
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
