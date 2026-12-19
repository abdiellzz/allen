import {continuityPanel,recommendationPanel,masteryPanel,reviewPanel} from './components/continuity.js';
import {actions,actionBar,welcome,memoryForm,savedPage,studyControls,bindStudy,resetStudy} from './components/learning.js';
import {icon,AllenMascot,AllenLoader,EmptyState} from './components/ui.js';
import {api,setToken,streamChat} from './services.js';
import {escapeHTML as esc,markdown} from './components/markdown.js';
import {homeV2Extras,chatV2Bar,chatActionText,libraryVisual,studyMethodPage} from './components/v2.js';
import {planAllenPage,bindPlanAllen} from './components/study-session.js';
import {adventureContinuityPage,bindAdventureContinuity} from './components/adventure-session.js';
import {teacherStudioPage,bindTeacherStudio,coursesPage,bindCourses} from './components/course-studio.js';
import {cloudSync} from './cloud-sync.js';

let cloudRuntimeRequired=false;
try{await cloudSync.handleAuthRedirect();const cloudResponse=await fetch('/api/cloud/status');if(cloudResponse.ok)cloudRuntimeRequired=(await cloudResponse.json()).required===true;}catch{}

// Older builds could leave a fair lock behind; normal launches always return to the desktop home.
try{localStorage.removeItem('allen-fair-lock');}catch{}

const $=s=>document.querySelector(s), content=$('#content');
const levels=['Primaria','Premedia','Media','Universidad / Técnico'];
const modules=[
 ['Tutor','📖','Tutor con Allen','Entiende el porqué, paso a paso.'],
 ['Preguntar','💬','Pregúntale a Allen','Una pregunta, un nuevo descubrimiento.'],
 ['Quiz','🎯','Pon a prueba tu curiosidad','Pequeños retos. Grandes aprendizajes.'],
 ['Matemáticas','🔢','Matemáticas sin miedo','Practica, equivócate y vuelve a intentar.'],
 ['Idiomas','🌎','Un mundo de palabras','Practica inglés a tu ritmo.'],
 ['Biblioteca','📚','Tu biblioteca offline','Ideas que siempre van contigo.'],
 ['Resumir','📝','Organiza tus apuntes','Convierte un texto en una guía de estudio.'],
 ['Explicar','💡','Explícame esto','Otra forma de entenderlo.'],
 ['Tarjetas','🧠','Tarjetas de estudio','Un poquito hoy. Más claro mañana.'],
 ['Programación','💻','Aprende programación','De una idea a tu primera línea de código.'],
 ['Futuro','🚀','Mi futuro','Explora caminos y descubre posibilidades.'],
 ['Aprende IA','✦','Aprende sobre IA','Conoce la tecnología que te acompaña.']
];
let rememberedProfile=1;try{rememberedProfile=Number(localStorage.getItem('allen-active-profile'))||1;}catch{}
let storedTheme='light';try{storedTheme=localStorage.getItem('allen-theme')||'light';}catch{}
if(!['light','dark'].includes(storedTheme))storedTheme='light';
document.documentElement.dataset.theme=storedTheme;
// render() checks the active profile after bootstrap before showing welcome.
let state={profiles:[],settings:{},catalog:{},profile:rememberedProfile,page:'Inicio',model:null,license:null};
let chat={messages:[],id:null,controller:null},quiz=null,pageEpoch=0;
let lastActivity=Date.now();
let pendingPrompt='';
let navigationFocusPending=false;
document.addEventListener('pointerdown',()=>lastActivity=Date.now());
document.addEventListener('keydown',()=>lastActivity=Date.now());
function toast(text){$('#toast').textContent=text;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').textContent='',6000);}
function profile(){return state.profiles.find(p=>p.id===state.profile)||state.profiles[0];}
function licenseDate(value){
 if(!value)return '—';
 try{return new Intl.DateTimeFormat('es-PA',{day:'numeric',month:'short',year:'numeric'}).format(new Date(value+'T12:00:00'));}
 catch{return value;}
}

function teacherSetupGate(){
 document.body.classList.add('license-locked');
 
 $('#profile-select').closest('label')?.classList.add('hidden');
 content.innerHTML=`
 <section class="license-gate" aria-labelledby="teacher-setup-title">
  <div class="license-card">
   <div class="license-mark">${icon('shield-check',28)}</div>
   <span class="eyebrow">CONFIGURACIÓN OBLIGATORIA</span>
   <h1 id="teacher-setup-title">Protege el modo profesor</h1>
   <p>Antes de usar ALLEN por primera vez, crea un PIN de profesor. Este PIN protege Teacher Studio, respaldos, recuperación y acciones administrativas.</p>
   <button id="teacher-setup-start" type="button">Crear PIN de profesor</button>
   <p class="muted">Usa entre 6 y 12 dígitos y guárdalo en un lugar seguro.</p>
  </div>
 </section>`;
 $('#teacher-setup-start').onclick=()=>guarded(async()=>{if(await ensureTeacherAccess()){toast('Seguridad docente configurada.');await bootstrap();state.page='Inicio';await render();}});
}

function cloudLoginGate(){
 document.body.classList.add('license-locked');
 content.innerHTML=`<section class="cloud-login-gate" aria-labelledby="cloud-login-title">
  <div class="cloud-login-card">
   <span class="cloud-login-star star-one" aria-hidden="true">✦</span><span class="cloud-login-star star-two" aria-hidden="true">✦</span><span class="cloud-login-star star-three" aria-hidden="true">✦</span><span class="cloud-login-star star-four" aria-hidden="true">✦</span>
   <div class="cloud-login-fields">
    <div class="cloud-login-brand"><span>i</span>Allen</div>
    <div class="cloud-login-tabs" role="group" aria-label="Acceso a tu cuenta">
     <button type="button" id="cloud-login-tab" aria-pressed="true">Iniciar sesión</button>
     <button type="button" id="cloud-register-tab" aria-pressed="false">Crear cuenta</button>
    </div>
    <div class="cloud-login-heading">
     <h1 id="cloud-login-title">Tus datos te acompañan</h1>
     <p id="cloud-login-description">Inicia sesión para abrir tu espacio privado.</p>
    </div>
    <form id="cloud-login-form">
     <label for="cloud-login-email">Correo electrónico</label>
     <input id="cloud-login-email" type="email" autocomplete="email" maxlength="254" required>
     <label for="cloud-login-password">Contraseña</label>
     <div class="cloud-login-password-wrap">
      <input id="cloud-login-password" type="password" autocomplete="current-password" minlength="8" maxlength="128" required>
      <button type="button" id="cloud-login-toggle-password" aria-label="Mostrar contraseña" aria-pressed="false">Mostrar</button>
     </div>
     <button type="submit" class="cloud-login-action" id="cloud-login-submit"><span id="cloud-login-action-label">Iniciar sesión</span><span aria-hidden="true">→</span></button>
    </form>
    <p id="cloud-login-feedback" role="status" aria-live="polite"></p>
    <p id="cloud-login-note" hidden>Al crear una cuenta, confirma el correo desde el enlace que te enviemos y luego vuelve para iniciar sesión.</p>
   </div>
   <div class="cloud-login-mascot">
    <div class="cloud-login-bubble">
     <h2 id="cloud-login-bubble-title">¡Hola, soy Allen!</h2>
     <span aria-hidden="true"></span>
     <p id="cloud-login-bubble-text">Tu guía para aprender, practicar y avanzar. ¿Entramos juntos?</p>
    </div>
    <img src="/static/assets/cloud-login/allen.webp" alt="Allen, el mono naranja con mochila, saludando" width="720" height="661" loading="eager" fetchpriority="high" decoding="async">
   </div>
  </div>
 </section>`;
 const form=$('#cloud-login-form'),email=$('#cloud-login-email'),password=$('#cloud-login-password'),feedback=$('#cloud-login-feedback'),submit=$('#cloud-login-submit'),toggle=$('#cloud-login-toggle-password'),loginTab=$('#cloud-login-tab'),registerTab=$('#cloud-register-tab'),card=content.querySelector('.cloud-login-card');
 let mode='signin',busy=false;
 function bubble(focus=''){
  const messages=busy?['¡Allá vamos!','Prepárate, esto se pone divertido.']:focus==='email'?['¿Cuál es tu correo?','Con él te reconozco cuando vuelvas.']:focus==='password'?['Shhh, no estoy mirando','Tu contraseña es solo tuya.']:mode==='signin'?['¡Hola, soy Allen!','Tu guía para aprender, practicar y avanzar. ¿Entramos juntos?']:['¡Qué bueno verte!','Crea tu cuenta y empezamos tu primera aventura.'];
  $('#cloud-login-bubble-title').textContent=messages[0];$('#cloud-login-bubble-text').textContent=messages[1];
  card.dataset.mascot=busy?'busy':focus;
 }
 function setMode(next){
  if(busy)return;
  mode=next;const login=mode==='signin';
  loginTab.setAttribute('aria-pressed',String(login));registerTab.setAttribute('aria-pressed',String(!login));
  $('#cloud-login-title').textContent=login?'Tus datos te acompañan':'Crea tu espacio';
  $('#cloud-login-description').textContent=login?'Inicia sesión para abrir tu espacio privado.':'Crea tu cuenta en un minuto y empieza a aprender con Allen.';
  $('#cloud-login-action-label').textContent=login?'Iniciar sesión':'Crear cuenta';
  $('#cloud-login-note').hidden=login;
  password.autocomplete=login?'current-password':'new-password';password.value='';feedback.textContent='';
  password.type='password';toggle.textContent='Mostrar';toggle.setAttribute('aria-label','Mostrar contraseña');toggle.setAttribute('aria-pressed','false');
  bubble();
 }
 loginTab.onclick=()=>setMode('signin');registerTab.onclick=()=>setMode('signup');
 toggle.onclick=()=>{const show=password.type==='password';password.type=show?'text':'password';toggle.textContent=show?'Ocultar':'Mostrar';toggle.setAttribute('aria-label',show?'Ocultar contraseña':'Mostrar contraseña');toggle.setAttribute('aria-pressed',String(show));};
 email.onfocus=()=>bubble('email');password.onfocus=()=>bubble('password');
 email.onblur=password.onblur=()=>bubble();
 form.onsubmit=async event=>{
  event.preventDefault();if(busy||!form.reportValidity())return;
  if(!email.value.trim()||password.value.length<8){feedback.textContent='Escribe un correo y una contraseña de al menos 8 caracteres.';return;}
  busy=true;submit.disabled=loginTab.disabled=registerTab.disabled=email.disabled=password.disabled=toggle.disabled=true;
  feedback.textContent='Conectando de forma segura…';bubble();
  try{
   feedback.textContent=mode==='signup'?await cloudSync.signUp(email.value.trim(),password.value):await cloudSync.signIn(email.value.trim(),password.value);
   if(cloudSync.signedIn)location.reload();else password.value='';
  }catch(error){feedback.textContent=error.message||'No se pudo completar la solicitud. Inténtalo de nuevo.';}
  finally{busy=false;submit.disabled=loginTab.disabled=registerTab.disabled=email.disabled=password.disabled=toggle.disabled=false;bubble();}
 };
}

function licenseGate(status){
 const machine=esc(status?.machine_id||'—');
 document.body.classList.add('license-locked');
 
 $('#profile-select').closest('label')?.classList.add('hidden');
 content.innerHTML=`
 <section class="license-gate" aria-labelledby="license-title">
  <div class="license-card">
   <div class="license-mark">${icon('key-round',28)}</div>
   <span class="eyebrow">ACTIVACIÓN OFFLINE</span>
   <h1 id="license-title">Activa ALLEN</h1>
   <p>Esta instalación necesita un archivo de licencia válido. La verificación ocurre completamente en este equipo y no requiere Internet.</p>
   <div class="license-machine">
    <span>ID DE ESTE EQUIPO</span>
    <code id="machine-id">${machine}</code>
    <button id="copy-machine-id" type="button">Copiar ID</button>
   </div>
   <label class="license-file button-like">
    Seleccionar archivo .license
    <input id="license-file" type="file" accept=".license,application/json" hidden>
   </label>
   <div id="license-feedback" class="license-feedback ${status?.state==='expired'||status?.state==='invalid'?'error':''}" role="status">
    ${esc(status?.message||'Solicita una licencia para este Machine ID.')}
   </div>
   <p class="muted">La licencia no limita la cantidad de perfiles, estudiantes o profesores dentro de esta instalación.</p>
  </div>
 </section>`;
 $('#copy-machine-id').onclick=async()=>{try{await navigator.clipboard.writeText(status.machine_id);toast('Machine ID copiado.');}catch{toast('Copia el Machine ID manualmente.');}};
 $('#license-file').onchange=async e=>{
  const file=e.target.files?.[0];if(!file)return;
  const feedback=$('#license-feedback');feedback.classList.remove('error');feedback.textContent='Verificando licencia…';
  try{
   const raw=await file.text();
   const result=await api('/license/activate','POST',{content:raw});
   state.license=result;
   toast('Licencia activada.');
   const ready=await bootstrap();
   if(ready){state.page=decodeURIComponent(location.hash.slice(1))||'Inicio';await render();state.model=await api('/model/status').catch(()=>null);}
  }catch(error){feedback.classList.add('error');feedback.textContent=error.message||'No se pudo activar esta licencia.';}
 };
}

function options(values,selected){return values.map(v=>`<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(v)}</option>`).join('');}
function field(label,id,values,selected){return `<label>${label}<select id="${id}">${options(values,selected)}</select></label>`;}
function heading(title,sub){return `<div class="page-heading"><div><div class="eyebrow">TU ESPACIO PARA CRECER</div><h1 tabindex="-1">${title}</h1><p class="muted">${sub}</p></div><span class="pill ai-state ${state.model?.connected?'green':''}">${esc(state.model?.connected?'IA LOCAL ACTIVA':state.model?'IA local sin conectar':'Comprobando IA…')}</span></div>`;}
const iconSVG=icon;
function stats(p){return `<div class="stats">${[['flame',p.streak,'días de racha'],['sparkles',p.xp,'XP de curiosidad'],['book-open',p.lessons,'ejercicios completados'],['target',p.quizzes,'quizzes completados']].map(([icon,v,label])=>`<div class="stat"><span class="stat-icon">${iconSVG(icon)}</span><div><b>${v}</b><small>${label}</small></div></div>`).join('')}</div>`;}
function applyAppearance(){document.documentElement.classList.toggle('large',state.settings.font_size==='grande');document.documentElement.classList.toggle('xlarge',state.settings.font_size==='muy grande');document.documentElement.classList.toggle('contrast',state.settings.high_contrast);}
function studentAvatar(){const palette=['🐵','🦊','🐼','🐸','🦉'].indexOf(profile()?.avatar);return `<span class="student-avatar palette-${Math.max(0,palette)}" aria-label="Avatar del estudiante">${icon('user-round',24)}</span>`;}
const whoButton=$('#who'),whoMenu=$('#who-menu');
if(whoButton&&whoMenu){
 whoButton.onclick=()=>{whoMenu.hidden=!whoMenu.hidden;whoButton.setAttribute('aria-expanded',String(!whoMenu.hidden));};
 whoMenu.addEventListener('click',e=>{if(e.target.closest('[data-page]')){whoMenu.hidden=true;whoButton.setAttribute('aria-expanded','false');}});
 document.addEventListener('click',e=>{if(!whoMenu.hidden&&!e.target.closest('#who-menu')&&!e.target.closest('#who')){whoMenu.hidden=true;whoButton.setAttribute('aria-expanded','false');}});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!whoMenu.hidden){whoMenu.hidden=true;whoButton.setAttribute('aria-expanded','false');}});
}
function updateProfiles(){try{localStorage.setItem('allen-active-profile',String(state.profile));}catch{}if($('#who-name'))$('#who-name').textContent=profile()?.name||'Invitado';const select=$('#profile-select');select.innerHTML=state.profiles.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('');select.value=state.profile;}
function network(){const label=cloudRuntimeRequired?'Cuenta segura · Supabase':'Local · nube opcional';$('#network').innerHTML=icon('shield-check',16)+' '+label;$('#network').title=cloudRuntimeRequired?'Tu base de datos se cifra y guarda por cuenta en Supabase.':'El uso habitual es local. La copia cifrada en la nube solo se envía cuando tú la guardas.'; }
addEventListener('online',network);addEventListener('offline',network);network();
window.addEventListener('allen-license-required',()=>guarded(async()=>{await bootstrap();}));
window.addEventListener('allen-teacher-auth-required',()=>{ensureTeacherAccess();});

async function ensureTeacherAccess(){
 try{
  const status=await api('/teacher/security/status');
  if(status.unlocked)return true;
  if(!status.configured){
   const pin=prompt('Crea un PIN de profesor de 6 a 12 dígitos. Se pedirá para Teacher Studio, respaldos y recuperación.');
   if(!pin)return false;
   const confirmPin=prompt('Confirma el PIN de profesor.');
   if(pin!==confirmPin){toast('Los PIN no coinciden.');return false;}
   await api('/teacher/security/setup','POST',{pin});
   toast('PIN de profesor configurado.');
   return true;
  }
  const pin=prompt('Introduce el PIN de profesor.');
  if(!pin)return false;
  await api('/teacher/security/unlock','POST',{pin});
  toast('Modo profesor desbloqueado.');
  return true;
 }catch(error){toast(error.message);return false;}
}
function applyDynamicStyles(root=document){
 root.querySelectorAll('[data-width-pct]').forEach(el=>el.style.width=Math.max(0,Math.min(100,Number(el.dataset.widthPct)||0))+'%');
 root.querySelectorAll('[data-height-pct]').forEach(el=>el.style.height=Math.max(0,Math.min(100,Number(el.dataset.heightPct)||0))+'%');
 root.querySelectorAll('[data-mastery-strong]').forEach(el=>{
  el.style.setProperty('--strong',Number(el.dataset.masteryStrong)||0);
  el.style.setProperty('--developing',Number(el.dataset.masteryDeveloping)||0);
  el.style.setProperty('--weak',Number(el.dataset.masteryWeak)||0);
  el.style.setProperty('--total',Math.max(1,Number(el.dataset.masteryTotal)||1));
 });
}

const navGroups=[
 ['INICIO','student',[['Inicio','house','Inicio']]],
 ['APRENDER','student',[['Aprender','book-open','Aprender'],['Cursos','library','Cursos'],['Biblioteca','library','Biblioteca']]],
 ['PRACTICAR','student',[['Practicar','target','Practicar'],['Quiz','target','Quiz'],['Tarjetas','layers','Tarjetas']]],
 ['TU PROGRESO','student',[['Progreso','chart-no-axes-column','Progreso'],['Perfil','user-round','Perfil']]],
 ['PROFESOR','teacher',[['Teacher Studio','book-open','Teacher Studio']]],
 ['SISTEMA','both',[['Configuración','settings','Configuración']]]
];
let storedMode='student';try{storedMode=localStorage.getItem('allen-workspace-mode')||'student';}catch{}
if(!['student','teacher'].includes(storedMode))storedMode='student';
document.body.dataset.workspaceMode=storedMode;
$('#nav').innerHTML=['Inicio','Aprender','Practicar','Progreso'].map(page=>`<button class="nav-btn" data-page="${page}"${page==='Inicio'?' aria-current="page"':''}>${page}</button>`).join('');




document.addEventListener('click',e=>{const button=e.target.closest('[data-page]');if(button)go(button.dataset.page);});

$('.skip').onclick=e=>{e.preventDefault();content.focus();content.scrollIntoView();};
$('#profile-select').addEventListener('change',async e=>{chat.controller?.abort();state.profile=Number(e.target.value);resetStudy();updateProfiles();chat={messages:[],id:null,controller:null};quiz=null;await render();});
$('#theme-toggle').onclick=()=>{
 const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
 document.documentElement.dataset.theme=theme;
 try{localStorage.setItem('allen-theme',theme);}catch{}
};
const palette=document.createElement('dialog');
palette.id='command-palette';
palette.hidden=true;
palette.setAttribute('aria-labelledby','command-title');
palette.innerHTML=`<section aria-labelledby="command-title">
 <h2 id="command-title">Buscar cursos, temas y acciones</h2>
 <input id="command-input" type="search" role="combobox" aria-label="Buscar en Allen" aria-expanded="true" aria-controls="command-results" autocomplete="off">
 <div id="command-results" role="listbox" aria-label="Destinos"></div>
 <button type="button" id="command-close">Cerrar</button></section>`;
document.body.append(palette);
const commandInput=$('#command-input'), results=$('#command-results');
let commandReturnFocus, selected=0, commandItems=[];
function filterCommands(){
 const query=commandInput.value.trim().toLocaleLowerCase('es');
 const pages=Array.from(document.querySelectorAll('#who-menu [data-page],#nav [data-page]'))
  .filter(b=>!b.hidden).map(b=>b.dataset.page);
 commandItems=[...new Set(pages)].filter(page=>page.toLocaleLowerCase('es').includes(query));
 selected=0;
 drawCommands();
}
function drawCommands(){
 results.innerHTML=commandItems.map((page,i)=>`<div id="destination-${i}" role="option" data-index="${i}" aria-selected="${i===selected}">${esc(page)}</div>`).join('')||'<p role="status">Sin coincidencias</p>';
 if(commandItems.length){
  commandInput.setAttribute('aria-activedescendant','destination-'+selected);
  results.children[selected].scrollIntoView({block:'nearest'});
 }else commandInput.removeAttribute('aria-activedescendant');
}
function chooseCommand(index){
 const page=commandItems[index];
 if(page){palette.close();go(page);}
}
function showCommands(){
 if(!profile()||document.body.classList.contains('license-locked')||palette.open)return;
 commandReturnFocus=document.activeElement;
 palette.hidden=false;
 palette.showModal();
 commandInput.value='';
 filterCommands();
 commandInput.focus();
}
palette.onclose=()=>{palette.hidden=true;commandReturnFocus?.focus();};
$('#command-close').onclick=()=>palette.close();
commandInput.oninput=filterCommands;
results.onclick=e=>{const item=e.target.closest('[data-index]');if(item)chooseCommand(Number(item.dataset.index));};
palette.onkeydown=e=>{
 if(e.key==='Escape'){e.preventDefault();palette.close();palette.hidden=true;return;}
 if(e.key==='Tab'){
  e.preventDefault();
  (document.activeElement===commandInput?$('#command-close'):commandInput).focus();
 }else if(e.target===commandInput){
  if(e.key==='Enter'){e.preventDefault();chooseCommand(selected);}
  if(['ArrowDown','ArrowUp'].includes(e.key)&&commandItems.length){
   e.preventDefault();
   selected=(selected+(e.key==='ArrowDown'?1:-1)+commandItems.length)%commandItems.length;
   drawCommands();
  }
 }
};
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&profile()){
  e.preventDefault();showCommands();
 }
});

function go(page){if(state.page===page){navigationFocusPending=true;render();return;}location.hash=encodeURIComponent(page);}
addEventListener('hashchange',()=>{chat.controller?.abort();state.page=decodeURIComponent(location.hash.slice(1))||'Inicio';navigationFocusPending=true;guarded(()=>render());});

function focusPageHeading(){
 const target=content.querySelector('h1');
 if(target){if(!target.hasAttribute('tabindex'))target.tabIndex=-1;target.focus({preventScroll:true});}
 else content.focus({preventScroll:true});
}
// Detecta si la pregunta del inicio es en realidad "quiero preparar un examen".
function detectExamIntent(text){
 const q=String(text||'').toLowerCase();
 const hit=['examen','parcial','prueba','evaluación','evaluacion','estudiar para'].some(term=>q.includes(term));
 if(!hit)return null;
 const subjects=['matemáticas','matematicas','redes','ciberseguridad','programación','programacion','python','inglés','ingles','ciencias','ia'];
 const subject=subjects.find(item=>q.includes(item))||'';
 // El plan espera las claves exactas con las que rellena su formulario.
 return {subject,goal:'Prepararme para examen',topics:[String(text||'').slice(0,400)]};
}

async function render(){
 const pageTitle=state.page==='Inicio'?'Inicio':state.page;
 document.title=`${pageTitle} · ALLEN`;
 if(profile()&&!profile().memory?.onboarded){location.replace('/welcome');return;}
 const epoch=++pageEpoch;$('#breadcrumb')&&($('#breadcrumb').textContent=state.page==='Inicio'?'Tu espacio de aprendizaje':state.page);
 document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===state.page));
 content.setAttribute('aria-busy','true');content.innerHTML=AllenLoader('Preparando tu espacio…');
 try{
  const pages={Guardado:()=>api('/saved?profile_id='+state.profile).then(savedPage),Inicio:homeSimple,Aprender:aprenderPage,Cursos:coursesPage,'Teacher Studio':teacherStudioPage,'Método Allen':()=>studyMethodPage(),'Plan Allen':()=>planAllenPage(profile().level),Practicar:practicarPage,Aventura:()=>adventureContinuityPage(api,state.profile),Perfil:profilePage,Quiz:quizPage,Matemáticas:quizPage,Biblioteca:libraryPage,Tarjetas:cardsPage,Progreso:progresoPage,Docente:progresoPage,Configuración:settingsPage,Privacidad:privacyPage};
  const html=await (pages[state.page]||chatPage)();if(epoch!==pageEpoch)return;
  content.innerHTML=html;content.setAttribute('aria-busy','false');applyDynamicStyles(content);
  document.body.classList.toggle('page-practicar',state.page==='Practicar');
  document.body.classList.toggle('page-inicio',state.page==='Inicio');
  document.body.classList.toggle('page-progreso',state.page==='Progreso'||state.page==='Docente');
  if(state.page==='Configuración')$('#profile-form')?.parentElement.remove();
  if(state.page==='Perfil'){const avatars=$('#profile-avatar');[...avatars.options].forEach((o,i)=>o.textContent=['Allen naranja','Allen ámbar','Allen crema','Allen verde','Allen violeta'][i]);}
  const group=['Quiz','Matemáticas','Tarjetas'].includes(state.page)?'Practicar':['Tutor','Explicar','Resumir','Aprende IA','Futuro','Idiomas','Programación'].includes(state.page)?'Aprender':state.page==='Método Allen'?'Aprender':state.page;
  document.querySelectorAll('#nav [data-page]').forEach(b=>{const on=b.dataset.page===group;b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  window.scrollTo({top:0,behavior:'instant'});
  const binds={'Método Allen':()=>{},Guardado:bindSaved,Inicio:bindHomeSimple,Aprender:bindAprender,Cursos:()=>bindCourses(content,{api,profileId:state.profile,toast,go}),'Teacher Studio':()=>bindTeacherStudio(content,{api,profileId:state.profile,toast}),'Plan Allen':()=>bindPlanAllen(content,{api,profileId:state.profile,profile:profile(),go,toast}),Practicar:bindPracticar,Aventura:()=>bindAdventureContinuity(content,state.profile,{api,toast,refresh:()=>render()}),Perfil:bindProfile,Quiz:bindQuiz,Matemáticas:bindQuiz,Biblioteca:bindLibrary,Tarjetas:bindCards,Progreso:bindProgress,Docente:bindProgress,Configuración:bindSettings,Privacidad:bindPrivacy};
  await (binds[state.page]||bindChat)();
  if(epoch===pageEpoch&&navigationFocusPending){navigationFocusPending=false;focusPageHeading();}
 }catch(error){if(window.__allenDebug)console.error('[render]',state.page,error);
 if(epoch===pageEpoch){navigationFocusPending=false;content.setAttribute('aria-busy','false');content.innerHTML=`<section class="panel global-error" role="alert">${AllenMascot('error')}<div><span class="eyebrow">ALGO NO CARGÓ BIEN</span><h1>Volvamos a intentarlo</h1><p>No pudimos preparar esta página. Tus datos locales no se borraron.</p><div class="row"><button class="primary" id="retry-page">Reintentar</button><button data-page="Inicio">Volver al inicio</button></div><details><summary>Ver detalles técnicos</summary><p>${esc(error.message)}</p></details></div></section>`;$('#retry-page')?.addEventListener('click',()=>render());}}
}
const INICIO_HTML="<div class=\"ip\"><svg class=\"z0\" width=\"0\" height=\"0\"><defs><path id=\"sp\" fill=\"currentColor\" d=\"M12 1c1 6 5 10 11 11-6 1-10 5-11 11-1-6-5-10-11-11 6-1 10-5 11-11z\"/><path id=\"ht\" fill=\"currentColor\" d=\"M12 21C4 14 2 10 2 7a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 3-2 7-10 14z\"/><circle id=\"rg\" r=\"8\" cx=\"12\" cy=\"12\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3.5\"/><path id=\"st\" fill=\"currentColor\" d=\"M12 2l2.9 6.6 7.1.7-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.3l7.1-.7z\"/></defs></svg><svg class=\"dc z1\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"dc z2\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"dc z3\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"dc z4\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"dc z5\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"dc z6\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><span class=\"dc dot z7\"></span><span class=\"dc dot z8\"></span><span class=\"dc dot z9\"></span><span class=\"dc dot z10\"></span><span class=\"dc dot z11\"></span><svg class=\"dc z12\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"dc z13\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"dc z14\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"dc z15\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"dc z16\" viewBox=\"0 0 24 24\"><use href=\"#rg\"/></svg><svg class=\"dc z17\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"dc z18\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"dc z19\" viewBox=\"0 0 24 24\"><use href=\"#rg\"/></svg><svg class=\"dc z20\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"dc z21\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"dc z22\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"dc z23\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"dc z24\" viewBox=\"0 0 24 24\"><use href=\"#rg\"/></svg><svg class=\"dc z25\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"dc z26\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"dc z27\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"dc z28\" viewBox=\"0 0 24 24\"><use href=\"#rg\"/></svg><svg class=\"dc z29\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"dc z30\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"dc z31\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"dc z32\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"dc z33\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"dc z34\" viewBox=\"0 0 24 24\"><use href=\"#rg\"/></svg><svg class=\"dc z35\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"fall z36\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"fall z37\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"fall z38\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"fall z39\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"fall z40\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"fall z41\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"fall z42\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"fall z43\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"fall z44\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"fall z45\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><span class=\"comet z46\"></span><span class=\"comet z47\"></span><span class=\"comet z48\"></span><svg class=\"wave\" viewBox=\"0 0 1440 120\" preserveAspectRatio=\"none\"><path fill=\"#FFE9CF\" d=\"M0 60c180-50 360-50 540 0s360 50 540 0 270-30 360-10v70H0z\"/><path fill=\"#FFDDB5\" d=\"M0 90c200-40 420-40 640 0s480 30 800-10v40H0z\"/></svg>\n<div class=\"sil pw x z49\"></div><div class=\"sil pp z50\"></div><div class=\"sil pl x z51\"></div><div class=\"sil pc z52\"></div>\n\n<div class=\"wrap\">\n\n<div class=\"hw\"><section class=\"hero\"><i class=\"hs pl z53\"></i><i class=\"hs pp z54\"></i><svg class=\"hd z55\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"hd z56\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"hd z57\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"hd z58\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg>\n<div class=\"txt\"><h1>¡Hola, <span id=\"nom\">abdiel</span>!</h1><span class=\"pill\">¿Jugamos a aprender?</span><form class=\"ask\"><input id=\"q\" aria-label=\"Pregúntale algo a Allen\" placeholder=\"Pregúntale algo a Allen…\"><button class=\"go2\" id=\"go\">¡Vamos!</button></form></div>\n<div class=\"mas\"><img src=\"/static/assets/inicio/p0.webp\" alt=\"Allen con un lápiz\"></div></section></div><section class=\"gl\" aria-label=\"Tu día\"><svg class=\"rope\" viewBox=\"0 0 1000 80\" preserveAspectRatio=\"none\" aria-hidden=\"true\"><path d=\"M0,10 Q250,74 500,38 T1000,10\" fill=\"none\" stroke=\"#4A2511\" stroke-width=\"4\" stroke-linecap=\"round\"/></svg><div class=\"pnt p1 z59\"><div class=\"pi z60\"><span class=\"ke\">⏱️</span><b class=\"n\">0 min</b><span class=\"kl\">de estudio hoy</span></div></div><div class=\"pnt p2 z61\"><div class=\"pi z62\"><span class=\"ke\">⭐</span><b class=\"n\">0 XP</b><span class=\"kl\">de progreso</span></div></div><div class=\"pnt p3 z63\"><div class=\"pi z64\"><span class=\"ke\">🔥</span><b class=\"n\">0 días</b><span class=\"kl\">de racha</span></div></div></section><section class=\"pn2\" aria-label=\"Qué quieres hacer\"><div class=\"sc bd z65\"><a class=\"sh bg0\" href=\"#aprender\"><h3>Aprender</h3><p>Materias y herramientas</p><span class=\"bt\">Entrar ›</span></a></div><div class=\"sc mt z66\"><a class=\"sh bg1\" href=\"#practicar\"><img class=\"al z67\" src=\"/static/assets/inicio/p6.webp\" alt=\"\"><h3>Practicar</h3><p>Aventura, quiz y ejercicios</p><span class=\"bt\">Entrar ›</span></a></div><div class=\"sc bs z68\"><a class=\"sh bg2\" href=\"#biblioteca\"><img class=\"al z69\" src=\"/static/assets/inicio/p8.webp\" alt=\"\"><p>Tus libros y apuntes</p><h3>Biblioteca</h3><span class=\"bt\">Entrar ›</span></a></div><div class=\"sc mc z70\"><a class=\"sh bg3\" href=\"#progreso\"><img class=\"al z71\" src=\"/static/assets/inicio/p10.webp\" alt=\"\"><h3>Progreso</h3><p>Mira cuánto has crecido</p><span class=\"bt\">Ver ›</span></a></div><div class=\"sc mp z70\"><div class=\"sh z72\"><img class=\"al z73\" src=\"/static/assets/inicio/p12.webp\" alt=\"\"><h3>Mi meta de hoy</h3><input id=\"meta\" aria-label=\"Meta de hoy\" placeholder=\"Ej.: repasar mates\"><div class=\"srow\"><button class=\"sb z74\" aria-label=\"Paso 1\">★</button><button class=\"sb z75\" aria-label=\"Paso 2\">★</button><button class=\"sb z76\" aria-label=\"Paso 3\">★</button><button class=\"sb z77\" aria-label=\"Paso 4\">★</button><button class=\"sb z78\" aria-label=\"Paso 5\">★</button></div></div></div><div class=\"sc sg z65\"><a class=\"sh bg4\" href=\"#recomienda\"><img class=\"al z79\" src=\"/static/assets/inicio/p14.webp\" alt=\"\"><h3>Allen recomienda</h3><p>Elige un tema y haz una práctica</p><span class=\"bt\">Empezar ›</span></a></div></section>\n<footer class=\"foot\"><span>Hecho para mentes curiosas</span><span>Privado y sin internet · tu progreso se queda aquí</span></footer></div>\n</div>\n";
// Inicio: héroe hexagonal, libreta del día y cuatro actividades (según el HTML).
async function homeSimple(){
 const name=profile().name||'';
 let goal='';
 try{goal=localStorage.getItem('allen-goal-'+state.profile)||'';}catch{}
 const progress=await api('/progress?profile_id='+state.profile);
 return INICIO_HTML.replace('<div class="ip">','<div class="ip home-dashboard">')
  .replace('class="go2"', 'class="go2 home-hero-actions"').replace('<span id="nom">abdiel</span>',`<span id="nom">${esc(name)}</span>`)
  .replace('<input id="meta"','<input id="meta" value="'+esc(goal)+'"') + '<div class="home-dashboard">'+homeV2Extras({progress,memory:profile().memory})+'</div>';
}

function bindHomeSimple(){
 const say=text=>toast(text);
 // Estrellas: guarda los pasos conseguidos y marca la racha de 5.
 const stars=[...content.querySelectorAll('.sb')];
 const paint=n=>stars.forEach((b,i)=>{const lit=i<n;b.classList.toggle('on',lit);b.setAttribute('aria-pressed',String(lit));b.textContent=lit?'★':'☆';});
 let current=0;try{current=Number(localStorage.getItem('allen-stars-'+state.profile))||0;}catch{}
 paint(current);
 stars.forEach((button,index)=>button.onclick=()=>{
  current=index+1<=current?index:index+1;
  try{localStorage.setItem('allen-stars-'+state.profile,String(current));}catch{}
  paint(current);
  say(current===5?'¡Lo lograste todo! 🎉':current?`¡Muy bien! ${current} de 5`:'¡Sigamos!');
 });
 // Meta del día.
 const meta=$('#meta');
 if(meta){
  meta.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();meta.blur();say(meta.value.trim()?'¡Meta guardada! Vamos por ella 💪':'¿Qué quieres lograr hoy?');}});
  meta.addEventListener('blur',()=>{if(meta.value.trim()){try{localStorage.setItem('allen-goal-'+state.profile,meta.value.trim());}catch{}}});
 }
 // Pregunta del héroe.
 const ask=content.querySelector('form.ask');
 if(ask)ask.addEventListener('submit',e=>{
  e.preventDefault();
  const value=($('#q')?.value||'').trim();
  if(!value){say('¡Escríbeme algo!');return;}
  const exam=detectExamIntent(value);
  if(exam){try{sessionStorage.setItem('allen-plan-prefill',JSON.stringify(exam));}catch{}go('Plan Allen');return;}
  pendingPrompt=value;go('Preguntar');
 });
 if($('#go')&&ask)$('#go').addEventListener('click',()=>ask.requestSubmit());
 // Enlaces de las tarjetas: usan los nombres reales de las páginas.
 const routes={aprender:'Aprender',practicar:'Practicar',biblioteca:'Biblioteca',progreso:'Progreso',recomienda:'Practicar'};
 content.querySelectorAll('a.sh').forEach(link=>link.addEventListener('click',e=>{
  e.preventDefault();
  const target=routes[(link.getAttribute('href')||'').replace('#','')];
  if(target)go(target);
 }));
}

let selectedSubject='Matemáticas';

const chatOptions={
 Tutor:['Explicación → ejemplo → práctica','Dame una pista','Revisa mi respuesta','Siguiente ejercicio'],
 Explicar:['Como si tuviera 10 años','Fácil','Normal','Avanzado','Dame un ejemplo','Usa una analogía','Hazme un resumen','Hazme preguntas'],
 Resumir:['Resumen corto','Puntos importantes','Guía de estudio','Preguntas para examen','Tarjetas de estudio'],
 Idiomas:['Traducción español → inglés','Traducción inglés → español','Significado y ejemplos','Vocabulario y pronunciación aproximada','Ejercicios','Conversación: en un restaurante'],
 Programación:['Lógica','Python','HTML','CSS','JavaScript','Explicar código','Encontrar errores','Desafío de programación','Revisar mi respuesta'],
 Futuro:['Descubrir áreas profesionales','Explorar una carrera','Ruta de aprendizaje','Preparar una entrevista','CV básico ficticio','Orientación tecnológica'],
 'Aprende IA':['Qué es IA','Machine Learning','Qué es un modelo','Qué es un LLM','Cómo aprende una IA','IA local y privacidad','Errores y alucinaciones','Uso responsable']
};
function chatPage(){const page=state.page,entry=modules.find(m=>m[0]===page),mode=page==='Preguntar'?'Aprender':page;
 return (page==='Preguntar'?`<div class="free-chat-heading">${AllenMascot('hello')}<div><h1>Pregúntame lo que quieras.</h1><p>Si algo no entiendes, podemos verlo de otra manera.</p></div></div>`:heading(entry?.[2]||'Pregúntale a Allen',entry?.[3]||'¿Qué quieres aprender hoy?'))+`
 ${page!=='Preguntar'?`<div class="panel"><div class="row toolbar">${field('Materia','chat-subject',Object.keys(state.catalog),selectedSubject)}${field('Nivel de tu perfil','chat-level',levels,profile().level)}${field('Cómo vamos a aprender','chat-option',chatOptions[page]||['Aprender paso a paso'])}</div><label class="check"><input type="checkbox" id="use-library">Consultar también mi biblioteca local</label><small class="muted">${mode==='Programación'?'El código se analiza como texto. No se ejecuta en este dispositivo.':'Allen puede equivocarse. Comparte tus dudas con tu docente.'}</small></div>`:'<label class="check"><input type="checkbox" id="use-library">Consultar mi biblioteca local</label>'}${studyControls()}
 ${state.model&&!state.model.connected?`<div class="model-notice">${AllenMascot("sleeping","small")}<div><b>Allen todavía está despertando.</b><p>La IA local está apagada, pero Plan Allen, aventuras, quizzes, tarjetas, biblioteca, Cornell, progreso y simulacros siguen disponibles.</p></div><button data-page="Quiz">Practicar ahora</button><button data-page="Aventura">Aventura</button><button data-page="Plan Allen">Planificar</button><button id="retry-model">Comprobar IA</button><button data-page="Configuración">Configuración</button></div>`:""}${chatV2Bar({subject:selectedSubject,level:profile().level,mode})}<div class="chat-layout"><section class="panel chat-panel"><div class="chat-header row spaced"><b class="chat-brand">${AllenMascot("happy","small")} Allen</b><div class="row"><button id="new-chat">＋ Nueva</button><button id="clear-chat" class="quiet">Limpiar</button></div></div><div class="messages" id="messages" aria-live="polite" aria-label="Conversación"></div><form class="composer" id="chat-form"><label for="chat-input" class="sr-only">Mensaje para Allen</label><textarea id="chat-input" maxlength="12000" required placeholder="${['Explicar','Resumir'].includes(page)?'Pega aquí el texto que quieres estudiar…':'Pregúntale algo a Allen…'}"></textarea><div class="row spaced"><small>Tu conversación se procesa localmente.</small><div class="row"><button type="button" id="stop" class="hidden">Detener</button><button class="primary" id="send">Enviar &nbsp; ↑</button></div></div></form></section><aside class="panel"><h2>Tus conversaciones</h2><p class="muted">${state.settings.save_history?'Guardadas hasta '+state.settings.retention_days+' días.':'Historial desactivado. Solo durante esta sesión.'}</p><div class="history" id="history"></div></aside></div>`;
}
function drawMessages(){const box=$('#messages');if(!box)return;box.innerHTML=chat.messages.length?chat.messages.map((m,i)=>`<article class="message ${m.role}">${m.role==='assistant'?AllenMascot('happy','small')+'<div class="answer-content">'+(m.content==='Allen está pensando…'?AllenLoader():markdown(m.content))+'</div>':studentAvatar()+esc(m.content)}${m.role==='assistant'?`<div class="message-tools">${!chat.controller?actionBar(i,m.content,chat.state||{},i===chat.messages.length-1):''}</div>`:''}</article>`).join(''):EmptyState('¿Qué te gustaría aprender?','Trae tus preguntas. Lo descubrimos juntos.','hello')+`<div class="suggestions">${['Explícame algo','Ayúdame a estudiar','Dame un ejemplo','Hazme preguntas','Ayúdame con una idea'].map(t=>`<button data-suggestion="${t}">${icon('lightbulb',16)} ${t}</button>`).join('')}</div>`;box.scrollTop=box.scrollHeight;}
async function loadHistory(){const rows=await api('/conversations?profile_id='+state.profile);if($('#history'))$('#history').innerHTML=rows.length?rows.map(r=>`<button data-conversation="${r.id}">${esc(r.title)}</button>`).join(''):'<p class="muted">Tu próxima pregunta puede ser el comienzo.</p>';}
async function bindChat(){bindStudy(toast);const sendPending=Boolean(pendingPrompt);try{const help=JSON.parse(sessionStorage.getItem('allen-course-help')||'null');if(help){pendingPrompt='Estoy estudiando «'+help.course+'», tema «'+help.topic+'». No lo entendí. Explícamelo más fácil, con un ejemplo concreto, usando este fragmento de mi curso como contexto: '+help.excerpt;selectedSubject=help.topic;sessionStorage.removeItem('allen-course-help');}}catch{}drawMessages();await loadHistory();if($('#retry-model'))$('#retry-model').onclick=()=>guarded(async()=>{state.model=await api('/model/status');toast(state.model.connected?'Allen está listo para ayudarte.':'Todavía no encontramos el modelo local.');render();}); if(pendingPrompt){$('#chat-input').value=pendingPrompt;pendingPrompt='';} $('#messages').addEventListener('click',e=>{const b=e.target.closest('[data-suggestion]');if(b){$('#chat-input').value=b.dataset.suggestion;$('#chat-input').focus();}});
 content.querySelectorAll('[data-v2-chat]').forEach(b=>b.onclick=()=>{const input=$('#chat-input');if(!input)return;input.value=chatActionText[b.dataset.v2Chat]||'';input.focus();});
 $('#chat-form').onsubmit=e=>{e.preventDefault();sendMessage();};
 $('#chat-input').onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();sendMessage();}};
 $('#new-chat').onclick=()=>{chat.controller?.abort();chat={messages:[],id:null,controller:null};$('#send').disabled=false;$('#stop').classList.add('hidden');drawMessages();$('#chat-input').focus();};
 $('#clear-chat').onclick=async()=>{if(!confirm('¿Limpiar esta conversación y eliminar su copia guardada?'))return;chat.controller?.abort();if(chat.id)await guarded(()=>api('/conversations/'+chat.id+'?profile_id='+state.profile,'DELETE'));chat={messages:[],id:null,controller:null};$('#send').disabled=false;$('#stop').classList.add('hidden');drawMessages();loadHistory();};
 $('#stop').onclick=()=>chat.controller?.abort();
 $('#messages').onclick=async e=>{const educational=e.target.closest('[data-learning-action]');if(educational&&!chat.controller){$('#chat-input').value=actions[educational.dataset.learningAction];sendMessage(false,educational.dataset.learningAction);return;}const save=e.target.closest('[data-save-answer]');if(save){await guarded(async()=>{const i=Number(save.dataset.saveAnswer);await api('/saved','POST',{profile_id:state.profile,title:(chat.messages.slice(0,i).reverse().find(m=>m.role==='user'&&!Object.values(actions).includes(m.content))?.content||'Idea para estudiar').slice(0,120),content:chat.messages[i].content.slice(0,20000)});toast('Guardado para estudiar.');});return;}const copy=e.target.closest('[data-copy]');if(copy){try{await navigator.clipboard.writeText(chat.messages[Number(copy.dataset.copy)].content);toast('Respuesta copiada.');}catch{toast('No se pudo copiar. Selecciona el texto y usa Ctrl+C.');}}if(e.target.closest('[data-regenerate]')&&!chat.controller)sendMessage(true);};
 if(sendPending)queueMicrotask(()=>sendMessage());
 $('#history').onclick=async e=>{const b=e.target.closest('[data-conversation]');if(!b)return;await guarded(async()=>{chat.controller?.abort();const row=await api('/conversations/'+b.dataset.conversation+'?profile_id='+state.profile);chat={messages:row.messages,id:row.id,controller:null,state:row.conversation_state||null};$('#send').disabled=false;$('#stop').classList.add('hidden');drawMessages();});};
}
async function sendMessage(regenerate=false,action=''){
 if(chat.controller)return;const input=$('#chat-input');let message=input.value.trim();
 if(regenerate){const previous=chat.messages.at(-2);if(previous?.role!=='user')return;message=previous.content;chat.messages.splice(-2);}
 if(!message)return;const previous=chat.messages.slice(-20).map(m=>({role:m.role,content:m.content.slice(0,12000)}));
 const currentChat=chat,epoch=pageEpoch;currentChat.controller=new AbortController();const controller=currentChat.controller;
 currentChat.messages.push({role:'user',content:message});input.value='';currentChat.messages.push({role:'assistant',content:'Allen está pensando…'});drawMessages();
 $('#send').disabled=true;$('#stop').classList.remove('hidden');let answer='',failed=false,done=false;
 try{
  const selectedLevel=$('#chat-level')?.value||profile().level;if(selectedLevel!==profile().level){const p=profile();await api('/profiles/'+p.id,'PUT',{name:p.name,age:p.age,avatar:p.avatar,level:selectedLevel});p.level=selectedLevel;}
  await streamChat({profile_id:state.profile,message,mode:state.page==='Preguntar'?'Aprender':(chatOptions[state.page]?state.page:'Aprender'),subject:$('#chat-subject')?.value||'General',option:$('#chat-option')?.value||'',action,conversation_state:currentChat.state||null,history:previous,conversation_id:currentChat.id,regenerate,use_library:$('#use-library').checked},controller.signal,event=>{
   if(event.type==='meta'&&event.queue_state==='queued'&&!answer){currentChat.messages.at(-1).content='Allen está terminando otra tarea…';if(epoch===pageEpoch&&chat===currentChat)drawMessages();}
   if(event.type==='meta'&&event.queue_state==='running'&&!answer){currentChat.messages.at(-1).content='Allen está pensando…';if(epoch===pageEpoch&&chat===currentChat)drawMessages();}
   if(event.type==='delta'){answer+=event.text;currentChat.messages.at(-1).content=answer;if(epoch===pageEpoch&&chat===currentChat)drawMessages();}
   if(event.type==='error'){failed=true;throw new Error(event.message);}
   if(event.type==='done'){done=true;currentChat.id=event.conversation_id;currentChat.state=event.conversation_state;if(event.demo)toast('Modo demo: esta respuesta no proviene de un modelo de IA.');}
  });
  if(!done)throw new Error('La respuesta se interrumpió. Puedes intentarlo de nuevo.');
 }catch(error){failed=true;currentChat.messages.at(-1).content=answer+(answer?'\n\n':'')+(error.name==='AbortError'?'Generación detenida. La respuesta parcial no se guardó.':error.message);}
 finally{if(done){const data=await api('/bootstrap').catch(()=>null);if(data){state.profiles=data.profiles;updateProfiles();}}currentChat.controller=null;if(epoch===pageEpoch&&chat===currentChat){$('#send').disabled=false;$('#stop').classList.add('hidden');drawMessages();loadHistory();}}
}

function quizPage(){const math=state.page==='Matemáticas';return heading(math?'Matemáticas sin miedo':'Quiz con Allen',math?'Un ejercicio, una explicación y otra oportunidad.':'Practica sin Internet. Conoce lo que dominas y lo que puedes repasar.')+`<section class="panel"><form id="quiz-config" class="stack"><div class="field-grid">${field('Materia','quiz-subject',math?['Matemáticas']:Object.keys(state.catalog),'Matemáticas')}${field('Tema','quiz-topic',state.catalog['Matemáticas'])}${field('Dificultad de matemáticas','quiz-difficulty',['Fácil','Normal','Difícil'])}${field('Tipo de respuesta','quiz-kind',['Selección múltiple','Verdadero / falso','Respuesta corta'])}<label>Número de preguntas<input type="number" id="quiz-count" min="1" max="10" value="${math?1:5}" required></label></div><p class="muted">Todos los temas incluyen hasta 10 preguntas distintas. La dificultad cambia los números en matemáticas.</p><div><button class="primary">${math?'Crear ejercicio':'Empezar mi quiz'} &nbsp; →</button></div></form></section><div id="quiz-body"></div>`;}
function bindQuiz(){
 $('#quiz-subject').onchange=()=>$('#quiz-topic').innerHTML=options(state.catalog[$('#quiz-subject').value]);
 $('#quiz-config').onsubmit=async e=>{e.preventDefault();await guarded(async()=>{quiz=await api('/quiz','POST',{profile_id:state.profile,subject:$('#quiz-subject').value,topic:$('#quiz-topic').value,difficulty:$('#quiz-difficulty').value,count:Number($('#quiz-count').value),kind:['multiple','boolean','short'][$('#quiz-kind').selectedIndex]});showQuiz();});};
 if(quiz)showQuiz();
}
function showQuiz(){
 const box=$('#quiz-body');if(!box)return;if(quiz.result){showResult(quiz.result);return;}
 quiz.answers??=[];if(quiz.answers.length===quiz.actual_count){box.innerHTML=EmptyState('Ya respondiste tu reto','Guarda el resultado para ver tu progreso.','celebrating')+'<button class="primary" id="finish-quiz">Guardar resultado</button>';$('#finish-quiz').onclick=()=>guarded(async()=>{quiz.result=await api('/quiz/'+quiz.id+'/submit','POST',{profile_id:state.profile,answers:quiz.answers});showResult(quiz.result);});return;}const i=quiz.answers.length,q=quiz.questions[i];
 box.innerHTML=`<section class="panel quiz-step"><div class="row spaced"><span class="eyebrow">A TU RITMO</span><b>Pregunta ${i+1} de ${quiz.actual_count}</b></div><progress value="${i}" max="${quiz.actual_count}" aria-label="Preguntas completadas"></progress><form id="answers"><fieldset><legend>${esc(q.prompt)}</legend>${q.options.length?q.options.map(o=>`<label class="answer-option"><input type="radio" name="answer" value="${esc(o)}" required>${esc(o)}</label>`).join(''):'<label>Tu respuesta<input name="answer" maxlength="500" required></label>'}</fieldset><button class="primary">Comprobar respuesta</button></form><div id="answer-feedback" aria-live="polite"></div></section>`;
 $('#answers').onsubmit=async e=>{e.preventDefault();const answer=new FormData(e.target).get('answer'),button=e.target.querySelector('button');button.disabled=true;try{const f=await api('/quiz/'+quiz.id+'/answer','POST',{profile_id:state.profile,index:i,answer});quiz.answers.push(answer);e.target.querySelectorAll('input').forEach(el=>el.disabled=true);$('#answer-feedback').innerHTML=`<div class="quiz-feedback ${f.correct?'correct':''}">${AllenMascot(f.correct?'celebrating':'thinking')}<div><h2>${icon(f.correct?'circle-check':'lightbulb')} ${f.correct?'¡Muy bien!':'Casi. Mira por qué…'}</h2><p>${esc(f.explanation)}</p><p>Respuesta: <b>${esc(f.answer)}</b></p><button class="primary" id="next-question">${i+1===quiz.actual_count?'Ver mi resultado':'Siguiente pregunta'}</button></div></div>`;$('#next-question').onclick=()=>guarded(async()=>{if(quiz.answers.length===quiz.actual_count){quiz.result=await api('/quiz/'+quiz.id+'/submit','POST',{profile_id:state.profile,answers:quiz.answers});showResult(quiz.result);}else showQuiz();});}catch(error){button.disabled=false;toast(error.message);}};
}
function showResult(r){if(!$('#quiz-body'))return;$('#quiz-body').innerHTML=`<section class="panel"><div class="eyebrow">OTRO PASO EN TU CAMINO</div><div class="score">${r.score}<span class="muted"> / ${r.total}</span></div>${AllenMascot("celebrating")}<h2>¡Otro paso en tu aprendizaje!</h2><p>Temas que dominas: ${esc(r.mastered.join(', ')||'Seguimos descubriendo.')}</p><p>Para repasar: ${esc(r.review.join(', ')||'¡Buen trabajo con estos ejercicios!')}</p>${r.feedback.map(f=>`<div class="feedback ${f.correct?'correct':''}"><b>${f.correct?'✓':'↻'} ${esc(f.prompt)}</b><p>Tu respuesta: ${esc(f.given)} · Respuesta: ${esc(f.answer)}</p><p>${esc(f.explanation)}</p></div>`).join('')}<div class="row"><button class="primary" id="practice-errors">Practicar errores</button><button id="another-quiz">Intentar otro quiz</button><button id="talk-quiz">Hablar con Allen sobre esto</button></div></section>`;$('#another-quiz').onclick=()=>{quiz=null;$('#quiz-body').innerHTML='';$('#quiz-config').requestSubmit();};$('#practice-errors').onclick=()=>{const topics=r.review.join(', ');pendingPrompt=topics?'Quiero practicar estos temas que fallé en mi último quiz: '+topics+'. Hazme una pregunta a la vez y dame pistas antes de mostrar la respuesta.':'Ponme un nuevo reto relacionado con este quiz.';go('Tutor');};$('#talk-quiz').onclick=()=>{pendingPrompt='Ayúdame a entender mi último quiz. Temas para repasar: '+(r.review.join(', ')||'ninguno')+'. Explícame qué debería reforzar y luego hazme una pregunta.';go('Preguntar');};}

async function libraryPage(){return heading('Tu biblioteca offline','Explora lecturas locales, filtra por materia y convierte contenido en práctica.')+`
 <section class="v2-adventure-hero v2-library-hero">
  <div><span class="eyebrow">BIBLIOTECA LOCAL</span><h2>Ideas que viajan contigo.</h2><p>Busca en tus lecturas incluidas o importa tus propios apuntes. Nada necesita una nube para abrirse.</p></div>
  <img src="/static/assets/allen-library.svg" alt="Allen junto a su biblioteca offline">
 </section>
 <section class="panel">
  <form id="library-search" class="v2-library-toolbar">
   <label>Buscar<input id="library-query" maxlength="200" placeholder="Fracciones, Python, privacidad…"></label>
   <label>Materia<select id="library-subject"><option value="">Todas</option></select></label>
   <button class="primary">Buscar</button>
  </form>
  <p class="muted">Contenido guardado en este dispositivo. Puedes añadir paquetes JSON, Markdown y TXT.</p>
  <details class="import-panel"><summary>Añadir mi biblioteca</summary><p>Importa apuntes en TXT o Markdown, o un JSON con title, subject y content. Hasta 90 KB por archivo; 20.000 caracteres por lectura.</p><form id="library-import" class="stack"><label>Archivo de lecturas<input id="library-file" type="file" accept=".json,.md,.txt" required></label><button class="primary">Importar a mi perfil</button></form><div id="library-packs"></div></details>
  <div id="library-results" class="v2-library-grid"></div>
  <div id="library-reader"></div>
 </section>`;}
async function bindLibrary(){
 let docsCache=[];
 function subjectOptions(docs){
  const select=$('#library-subject');if(!select)return;
  const current=select.value;
  const subjects=[...new Set(docs.map(d=>d.subject).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
  select.innerHTML='<option value="">Todas</option>'+subjects.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');
  if(subjects.includes(current))select.value=current;
 }
 function indexFor(content){
  const headings=String(content||'').split('\n').filter(line=>/^#{1,3}\s+/.test(line)).map(line=>line.replace(/^#{1,3}\s+/,'').trim()).slice(0,8);
  return headings.length?headings:['Lectura completa'];
 }
 function openReader(doc){
  const reader=$('#library-reader');if(!reader)return;
  const headings=indexFor(doc.content);
  const minutes=Math.max(1,Math.ceil(String(doc.content||'').split(/\s+/).length/180));
  reader.innerHTML=`<section class="v2-reading-shell">
   <aside class="v2-reading-index"><span class="eyebrow">ÍNDICE</span>${headings.map((h,i)=>`<button type="button" data-reader-anchor="${i}">${esc(h)}</button>`).join('')}<hr><button type="button" id="reader-focus">Modo concentración</button><div class="row"><button type="button" data-reader-size="-1">A−</button><button type="button" data-reader-size="1">A+</button></div></aside>
   <article class="v2-reading-main" id="reader-main"><div class="row spaced"><div><span class="eyebrow">${esc(doc.subject||'Lectura')}</span><h1>${esc(doc.title)}</h1></div><span class="pill">≈ ${minutes} min</span></div><progress value="1" max="1" aria-label="Lectura abierta"></progress><div class="reading">${markdown(doc.content)}</div></article>
   <aside class="v2-reading-aside"><img src="${libraryVisual(doc.subject)}" alt="" class="reader-side-image"><h3>Aprende haciendo</h3><button type="button" id="reader-ask">Preguntar a Allen</button><button type="button" id="reader-quiz">Hazme preguntas</button><button type="button" data-page="Tarjetas">Crear tarjeta</button></aside>
  </section>`;
  let size=1;
  $('#reader-focus').onclick=()=>{$('.v2-reading-main').classList.toggle('focus');document.querySelector('.v2-reading-index').classList.toggle('hidden');document.querySelector('.v2-reading-aside').classList.toggle('hidden');};
  reader.querySelectorAll('[data-reader-size]').forEach(b=>b.onclick=()=>{size=Math.max(.85,Math.min(1.35,size+Number(b.dataset.readerSize)*.1));$('#reader-main').style.fontSize=size+'em';});
  $('#reader-ask').onclick=()=>{pendingPrompt='Estoy leyendo «'+doc.title+'». Ayúdame a entender esta idea de la lectura: '+String(doc.content).replace(/[#*\`]/g,'').slice(0,1200);go('Preguntar');};
  $('#reader-quiz').onclick=()=>{pendingPrompt='Estoy estudiando «'+doc.title+'». Hazme 3 preguntas para comprobar que entendí esta lectura. No me des las respuestas hasta que conteste. Contexto: '+String(doc.content).replace(/[#*\`]/g,'').slice(0,1800);go('Preguntar');};
  reader.scrollIntoView({behavior:'smooth',block:'start'});
 }
 async function search(){
  docsCache=await api('/library?profile_id='+state.profile+'&q='+encodeURIComponent($('#library-query').value));
  subjectOptions(docsCache);
  const subject=$('#library-subject')?.value||'';
  const docs=subject?docsCache.filter(d=>d.subject===subject):docsCache;
  if(!$('#library-results'))return;
  $('#library-results').innerHTML=docs.length?docs.map((d,i)=>{
   const clean=d.content.replace(/[#*\`]/g,'').replace(/\s+/g,' ').trim();
   const minutes=Math.max(1,Math.ceil(clean.split(/\s+/).length/180));
   return `<article class="v2-library-card"><img src="${libraryVisual(d.subject)}" alt=""><div class="v2-library-copy"><span class="eyebrow">${esc(d.subject||'LECTURA')}</span><h2>${esc(d.title)}</h2><p>${esc(clean.slice(0,150))}${clean.length>150?'…':''}</p><div class="row spaced"><small>≈ ${minutes} min</small><button data-read="${i}">Leer</button></div></div></article>`;
  }).join(''):'<p class="empty">No encontramos ese tema. Prueba otra palabra o cambia el filtro.</p>';
  $('#library-results').onclick=e=>{const b=e.target.closest('[data-read]');if(b){const visible=subject?docsCache.filter(d=>d.subject===subject):docsCache;openReader(visible[Number(b.dataset.read)]);}};
 }
 $('#library-search').onsubmit=e=>{e.preventDefault();guarded(search);};
 $('#library-subject').onchange=()=>guarded(search);
 async function packs(){const rows=await api('/library/packs?profile_id='+state.profile);$('#library-packs').innerHTML=rows.map(r=>`<div class="row spaced library-card"><span>${esc(r.title)}</span><button data-delete-pack="${r.id}">Eliminar biblioteca</button></div>`).join('');}
 $('#library-import').onsubmit=e=>{e.preventDefault();guarded(async()=>{const file=$('#library-file').files[0];if(!file||file.size>90000)throw new Error('Elige un archivo de hasta 90 KB.');const result=await api('/library/import','POST',{profile_id:state.profile,filename:file.name,content:await file.text()});toast(result.count+' lecturas importadas.');$('#library-import').reset();await packs();await search();});};
 $('#library-packs').onclick=e=>{const b=e.target.closest('[data-delete-pack]');if(b&&confirm('¿Eliminar esta biblioteca importada?'))guarded(async()=>{await api('/library/packs/'+b.dataset.deletePack+'?profile_id='+state.profile,'DELETE');await packs();await search();});};
 await packs();await search();
}

async function cardsPage(){return heading('Un poquito cada día','Tus tarjetas vuelven cuando es momento de repasarlas.')+`<div class="field-grid"><section class="panel"><h2>Crear una tarjeta</h2><p class="muted">Convierte tus apuntes en una pregunta y su respuesta. También puedes generar propuestas desde un tema, texto o apuntes con tu modelo local.</p><form id="card-form" class="stack"><label>Pregunta<input id="card-question" maxlength="500" required></label><label>Respuesta<textarea id="card-answer" maxlength="2000" required></textarea></label><button class="primary">Guardar tarjeta</button></form></section><section class="panel"><h2>Tu repaso de hoy</h2><div id="card-study"></div></section></div><section class="panel"><h2>Mis tarjetas</h2><div id="card-list"></div></section><section class="panel"><h2>Generar con mi IA local</h2><p class="muted">Revisa las tarjetas propuestas antes de guardarlas. Esta herramienta necesita el modelo local.</p><form id="card-generate" class="stack"><div class="field-grid">${field("Origen","card-source-kind",["Tema","Texto","Apuntes"])}<label>Cantidad<input id="card-count" type="number" min="1" max="10" value="5" required></label></div><label>Tema o contenido<textarea id="card-source" maxlength="8000" required></textarea></label><div><button class="primary" id="generate-cards-button">Generar propuestas</button></div></form><div id="card-proposals"></div></section>`;}
async function bindCards(){const cards=await api('/flashcards?profile_id='+state.profile);const d=new Date(),today=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;const due=cards.filter(c=>c.due<=today);let index=0;
 function show(){if(!$('#card-study'))return;const card=due[index];$('#card-study').innerHTML=card?`<div class="flashcard"><p class="muted">${index+1} / ${due.length} pendientes</p><h2>${esc(card.question)}</h2><button id="reveal">Mostrar respuesta</button><div id="card-back" class="hidden"><p>${esc(card.answer)}</p><div class="row">${[['No la sé','Otra vez'],['Difícil','Difícil'],['Bien','Bien'],['Fácil','Fácil']].map(([value,label])=>`<button data-rating="${value}">${label}</button>`).join('')}</div></div></div>`:`<div class="empty">${AllenMascot("studying")}<h2>¡Todo al día!</h2><p>Crea una tarjeta o vuelve en tu próxima fecha de repaso.</p></div>`;if(card){$('#reveal').onclick=()=>{$('#card-back').classList.remove('hidden');$('#reveal').classList.add('hidden');};$('#card-back').onclick=e=>{const b=e.target.closest('[data-rating]');if(b)guarded(async()=>{const review=await api('/flashcards/'+card.id+'/review','POST',{profile_id:state.profile,rating:b.dataset.rating});card.reviews++;if($('#card-meta-'+card.id))$('#card-meta-'+card.id).textContent='Próximo repaso: '+review.due+' · '+card.reviews+' repasos';index++;show();});};}}
 $('#card-generate').onsubmit=e=>{e.preventDefault();guarded(async()=>{const button=$('#generate-cards-button');button.disabled=true;button.textContent='Allen está pensando…';try{const generated=await api('/flashcards/generate','POST',{profile_id:state.profile,source:$('#card-source').value,kind:$('#card-source-kind').value,count:Number($('#card-count').value)});$('#card-proposals').innerHTML=generated.cards.map((c,i)=>`<div class="library-card"><h3>${esc(c.question)}</h3><p>${esc(c.answer)}</p><button data-save-proposal="${i}">Guardar esta tarjeta</button></div>`).join('');$('#card-proposals').onclick=event=>{const b=event.target.closest('[data-save-proposal]');if(b)guarded(async()=>{b.disabled=true;try{await api('/flashcards','POST',{profile_id:state.profile,...generated.cards[Number(b.dataset.saveProposal)]});b.textContent='Guardada ✓';toast('Tarjeta guardada. Vuelve a Estudiar para repasarla.');}catch(error){b.disabled=false;throw error;}});};}finally{button.disabled=false;button.textContent='Generar propuestas';}});};
 show();$('#card-list').innerHTML=cards.length?cards.map(c=>`<div class="library-card row spaced"><div><b>${esc(c.question)}</b><p id="card-meta-${c.id}">Próximo repaso: ${esc(c.due)} · ${c.reviews} repasos</p></div><button data-delete-card="${c.id}">Eliminar</button></div>`).join(''):'<p class="muted">Tu primera tarjeta empieza con una buena pregunta.</p>';
 $('#card-form').onsubmit=e=>{e.preventDefault();guarded(async()=>{await api('/flashcards','POST',{profile_id:state.profile,question:$('#card-question').value,answer:$('#card-answer').value});toast('Tarjeta guardada.');render();});};
 $('#card-list').onclick=e=>{const b=e.target.closest('[data-delete-card]');if(b&&confirm('¿Eliminar esta tarjeta?'))guarded(async()=>{await api('/flashcards/'+b.dataset.deleteCard+'?profile_id='+state.profile,'DELETE');render();});};
}

/* --- Progreso: reconstruido desde "iAllen progreso.html" --- */
const PROGRESO_HTML="<div class=\"pg-wrap\"><div class=\"pg-deco\" aria-hidden=\"true\"><span class=\"dgallen\"><img src=\"/static/assets/progreso/d70.webp\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dgallen2\"><img src=\"/static/assets/progreso/d73.webp\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg0\"><img src=\"/static/assets/progreso/d0.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg1\"><img src=\"/static/assets/progreso/d1.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg2\"><img src=\"/static/assets/progreso/d12.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg3\"><img src=\"/static/assets/progreso/d13.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg4\"><img src=\"/static/assets/progreso/d14.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg5\"><img src=\"/static/assets/progreso/d0.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg6\"><img src=\"/static/assets/progreso/d1.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg7\"><img src=\"/static/assets/progreso/d12.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg8\"><img src=\"/static/assets/progreso/d13.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg9\"><img src=\"/static/assets/progreso/d14.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg10\"><img src=\"/static/assets/progreso/d0.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg11\"><img src=\"/static/assets/progreso/d1.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg12\"><img src=\"/static/assets/progreso/d12.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg13\"><img src=\"/static/assets/progreso/d13.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg14\"><img src=\"/static/assets/progreso/d14.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg15\"><img src=\"/static/assets/progreso/d0.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg16\"><img src=\"/static/assets/progreso/d1.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg17\"><img src=\"/static/assets/progreso/d12.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg18\"><img src=\"/static/assets/progreso/d13.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg19\"><img src=\"/static/assets/progreso/d14.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg20\"><img src=\"/static/assets/progreso/d0.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg21\"><img src=\"/static/assets/progreso/d1.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg22\"><img src=\"/static/assets/progreso/d12.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg23\"><img src=\"/static/assets/progreso/d13.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg24\"><img src=\"/static/assets/progreso/d14.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg25\"><img src=\"/static/assets/progreso/d0.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg26\"><img src=\"/static/assets/progreso/d1.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg27\"><img src=\"/static/assets/progreso/d12.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg28\"><img src=\"/static/assets/progreso/d13.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg29\"><img src=\"/static/assets/progreso/d14.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg30\"><img src=\"/static/assets/progreso/d0.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg31\"><img src=\"/static/assets/progreso/d1.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg32\"><img src=\"/static/assets/progreso/d12.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg33\"><img src=\"/static/assets/progreso/d13.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg34\"><img src=\"/static/assets/progreso/d14.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg35\"><img src=\"/static/assets/progreso/d0.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg36\"><img src=\"/static/assets/progreso/d1.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg37\"><img src=\"/static/assets/progreso/d12.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg38\"><img src=\"/static/assets/progreso/d13.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg39\"><img src=\"/static/assets/progreso/d14.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg40\"><img src=\"/static/assets/progreso/d0.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg41\"><img src=\"/static/assets/progreso/d1.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg42\"><img src=\"/static/assets/progreso/d12.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg43\"><img src=\"/static/assets/progreso/d13.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg44\"><img src=\"/static/assets/progreso/d14.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg45\"><img src=\"/static/assets/progreso/d0.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg46\"><img src=\"/static/assets/progreso/d1.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg47\"><img src=\"/static/assets/progreso/d12.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg48\"><img src=\"/static/assets/progreso/d13.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg49\"><img src=\"/static/assets/progreso/d14.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg50\"><img src=\"/static/assets/progreso/d0.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg51\"><img src=\"/static/assets/progreso/d1.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg52\"><img src=\"/static/assets/progreso/d12.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg53\"><img src=\"/static/assets/progreso/d13.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg54\"><img src=\"/static/assets/progreso/d14.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg55\"><img src=\"/static/assets/progreso/d0.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg56\"><img src=\"/static/assets/progreso/d1.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg57\"><img src=\"/static/assets/progreso/d12.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg58\"><img src=\"/static/assets/progreso/d13.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg59\"><img src=\"/static/assets/progreso/d14.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg60\"><img src=\"/static/assets/progreso/d0.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg61\"><img src=\"/static/assets/progreso/d1.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg62\"><img src=\"/static/assets/progreso/d12.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg63\"><img src=\"/static/assets/progreso/d13.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg64\"><img src=\"/static/assets/progreso/d14.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg65\"><img src=\"/static/assets/progreso/d0.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg66\"><img src=\"/static/assets/progreso/d1.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg67\"><img src=\"/static/assets/progreso/d12.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg68\"><img src=\"/static/assets/progreso/d13.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg69\"><img src=\"/static/assets/progreso/d14.svg\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg70\"><img src=\"/static/assets/progreso/d70.webp\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg71\"><img src=\"/static/assets/progreso/d71.webp\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg72\"><img src=\"/static/assets/progreso/d72.webp\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg73\"><img src=\"/static/assets/progreso/d73.webp\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg74\"><img src=\"/static/assets/progreso/d74.webp\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg75\"><img src=\"/static/assets/progreso/d75.webp\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg76\"><img src=\"/static/assets/progreso/d72.webp\" alt=\"\" aria-hidden=\"true\"></span><span class=\"dg77\"><img src=\"/static/assets/progreso/d70.webp\" alt=\"\" aria-hidden=\"true\"></span></div><main id=\"progreso\" class=\"pg-main\">\n<section class=\"pg-sec\"><div class=\"pg-hero\"><div class=\"pg-hero__txt\"><h1>¡Vas muy bien,<br>__NAME__!</h1><p>Mira todo lo que lograste.</p></div></div></section>\n<div class=\"pg-row\"><div class=\"pg-card\"><svg class=\"pg-art\" aria-hidden=\"true\" viewBox=\"-34 -22 348 418\"><path d=\"M250 320q60 10 40-60\" fill=\"none\" stroke=\"#C2550A\" stroke-width=\"12\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><circle cx=\"290\" cy=\"254\" r=\"18\" fill=\"#FF7A1A\" stroke=\"#C2550A\" stroke-width=\"6\"/><path d=\"M272 150L287 181L263 203L268 238L238 250L230 284L199 282L181 312L152 297L126 317L104 292L73 300L60 268L29 263L28 228L0 211L10 177L-10 150L10 123L0 89L28 72L29 37L60 32L73 -0L104 8L126 -17L152 3L181 -12L199 18L230 16L238 50L268 62L263 97L287 119Z\" fill=\"#FF7A1A\" stroke=\"#C2550A\" stroke-width=\"6\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M258 174L267 204L242 220L241 252L213 257L201 286L173 279L153 302L130 284L103 297L87 271L59 272L52 241L25 231L28 199L6 179L20 151L6 123L28 102L24 70L51 60L58 29L86 30L102 4L128 16L152 -2L172 21L200 13L212 42L240 47L242 79L267 94L258 125L276 149Z\" fill=\"#FFA62B\" stroke=\"#C2550A\" stroke-width=\"6\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><circle cx=\"66\" cy=\"62\" r=\"30\" fill=\"#FFD23F\" stroke=\"#C99A00\" stroke-width=\"7\"/><circle cx=\"214\" cy=\"62\" r=\"30\" fill=\"#FFD23F\" stroke=\"#C99A00\" stroke-width=\"7\"/><circle cx=\"66\" cy=\"62\" r=\"14\" fill=\"#FF9A8A\" stroke=\"none\" stroke-width=\"0\"/><circle cx=\"214\" cy=\"62\" r=\"14\" fill=\"#FF9A8A\" stroke=\"none\" stroke-width=\"0\"/><path d=\"M140 58C232 58 272 120 272 220C272 330 232 374 140 374C48 374 8 330 8 220C8 120 48 58 140 58Z\" fill=\"#FFD23F\" stroke=\"#C99A00\" stroke-width=\"8\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M140 156C214 150 250 190 246 262C242 340 200 358 140 358C80 358 38 340 34 262C30 190 66 150 140 156Z\" fill=\"#FFF8EC\" stroke=\"none\" stroke-width=\"0\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><ellipse cx=\"82\" cy=\"368\" rx=\"40\" ry=\"20\" transform=\"rotate(0 82 368)\" fill=\"#FFD23F\" stroke=\"#C99A00\" stroke-width=\"7\"/><ellipse cx=\"198\" cy=\"368\" rx=\"40\" ry=\"20\" transform=\"rotate(0 198 368)\" fill=\"#FFD23F\" stroke=\"#C99A00\" stroke-width=\"7\"/><ellipse cx=\"140\" cy=\"128\" rx=\"46\" ry=\"30\" transform=\"rotate(0 140 128)\" fill=\"#FFF1C9\" stroke=\"none\" stroke-width=\"0\"/><circle cx=\"100\" cy=\"92\" r=\"12\" fill=\"#3A1D0C\"/><circle cx=\"103\" cy=\"89\" r=\"4.0\" fill=\"#FFFFFF\"/><circle cx=\"180\" cy=\"92\" r=\"12\" fill=\"#3A1D0C\"/><circle cx=\"183\" cy=\"89\" r=\"4.0\" fill=\"#FFFFFF\"/><path d=\"M128 117Q140 110 152 117Q148 130 140 131Q132 130 128 117Z\" fill=\"#3A1D0C\" stroke=\"none\" stroke-width=\"0\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M140 130v6M122 137q9 12 18 0q9 12 18 0\" fill=\"none\" stroke=\"#3A1D0C\" stroke-width=\"4\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><circle cx=\"62\" cy=\"130\" r=\"12\" fill=\"#FF7F7F\" opacity=\".6\"/><circle cx=\"218\" cy=\"130\" r=\"12\" fill=\"#FF7F7F\" opacity=\".6\"/></svg><div class=\"pg-card__face\"><div class=\"pg-card__n\">__MIN__</div><div class=\"pg-card__l\">minutos aprendiendo</div></div></div><div class=\"pg-card\"><svg class=\"pg-art\" aria-hidden=\"true\" viewBox=\"-34 -22 348 418\"><ellipse cx=\"30\" cy=\"300\" rx=\"26\" ry=\"62\" transform=\"rotate(28 30 300)\" fill=\"#7DDCCB\" stroke=\"#2F9685\" stroke-width=\"7\"/><ellipse cx=\"250\" cy=\"300\" rx=\"26\" ry=\"62\" transform=\"rotate(-28 250 300)\" fill=\"#7DDCCB\" stroke=\"#2F9685\" stroke-width=\"7\"/><circle cx=\"80\" cy=\"64\" r=\"48\" fill=\"#7DDCCB\" stroke=\"#2F9685\" stroke-width=\"7\"/><circle cx=\"200\" cy=\"64\" r=\"48\" fill=\"#7DDCCB\" stroke=\"#2F9685\" stroke-width=\"7\"/><path d=\"M140 58C232 58 272 120 272 220C272 330 232 374 140 374C48 374 8 330 8 220C8 120 48 58 140 58Z\" fill=\"#7DDCCB\" stroke=\"#2F9685\" stroke-width=\"8\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><circle cx=\"80\" cy=\"62\" r=\"31\" fill=\"#FFFFFF\" stroke=\"#2F9685\" stroke-width=\"7\"/><circle cx=\"200\" cy=\"62\" r=\"31\" fill=\"#FFFFFF\" stroke=\"#2F9685\" stroke-width=\"7\"/><circle cx=\"82\" cy=\"64\" r=\"17\" fill=\"#3A1D0C\"/><circle cx=\"85\" cy=\"61\" r=\"5.666666666666667\" fill=\"#FFFFFF\"/><circle cx=\"198\" cy=\"64\" r=\"17\" fill=\"#3A1D0C\"/><circle cx=\"201\" cy=\"61\" r=\"5.666666666666667\" fill=\"#FFFFFF\"/><path d=\"M140 156C214 150 250 190 246 262C242 340 200 358 140 358C80 358 38 340 34 262C30 190 66 150 140 156Z\" fill=\"#FFF8EC\" stroke=\"none\" stroke-width=\"0\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><ellipse cx=\"82\" cy=\"368\" rx=\"40\" ry=\"20\" transform=\"rotate(0 82 368)\" fill=\"#7DDCCB\" stroke=\"#2F9685\" stroke-width=\"7\"/><ellipse cx=\"198\" cy=\"368\" rx=\"40\" ry=\"20\" transform=\"rotate(0 198 368)\" fill=\"#7DDCCB\" stroke=\"#2F9685\" stroke-width=\"7\"/><path d=\"M84 112Q140 166 196 112Z\" fill=\"#8A1F2D\" stroke=\"#3A1D0C\" stroke-width=\"5\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M116 134q24-12 48 0q-24 16-48 0Z\" fill=\"#FF7F8F\" stroke=\"none\" stroke-width=\"0\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><circle cx=\"62\" cy=\"130\" r=\"12\" fill=\"#FF7F7F\" opacity=\".6\"/><circle cx=\"218\" cy=\"130\" r=\"12\" fill=\"#FF7F7F\" opacity=\".6\"/></svg><div class=\"pg-card__face\"><div class=\"pg-card__n\">__STREAK__</div><div class=\"pg-card__l\">día seguido</div></div></div><div class=\"pg-card\"><svg class=\"pg-art\" aria-hidden=\"true\" viewBox=\"-34 -22 348 418\"><circle cx=\"58\" cy=\"70\" r=\"42\" fill=\"#33241F\" stroke=\"#33241F\" stroke-width=\"7\"/><circle cx=\"222\" cy=\"70\" r=\"42\" fill=\"#33241F\" stroke=\"#33241F\" stroke-width=\"7\"/><ellipse cx=\"26\" cy=\"264\" rx=\"28\" ry=\"58\" transform=\"rotate(24 26 264)\" fill=\"#33241F\" stroke=\"#33241F\" stroke-width=\"7\"/><ellipse cx=\"254\" cy=\"264\" rx=\"28\" ry=\"58\" transform=\"rotate(-24 254 264)\" fill=\"#33241F\" stroke=\"#33241F\" stroke-width=\"7\"/><path d=\"M140 58C232 58 272 120 272 220C272 330 232 374 140 374C48 374 8 330 8 220C8 120 48 58 140 58Z\" fill=\"#FFFFFF\" stroke=\"#D0634E\" stroke-width=\"8\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M140 156C214 150 250 190 246 262C242 340 200 358 140 358C80 358 38 340 34 262C30 190 66 150 140 156Z\" fill=\"#FFAB99\" stroke=\"none\" stroke-width=\"0\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><ellipse cx=\"82\" cy=\"368\" rx=\"40\" ry=\"20\" transform=\"rotate(0 82 368)\" fill=\"#33241F\" stroke=\"#D0634E\" stroke-width=\"7\"/><ellipse cx=\"198\" cy=\"368\" rx=\"40\" ry=\"20\" transform=\"rotate(0 198 368)\" fill=\"#33241F\" stroke=\"#D0634E\" stroke-width=\"7\"/><ellipse cx=\"98\" cy=\"96\" rx=\"28\" ry=\"35\" transform=\"rotate(35 98 96)\" fill=\"#33241F\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"182\" cy=\"96\" rx=\"28\" ry=\"35\" transform=\"rotate(-35 182 96)\" fill=\"#33241F\" stroke=\"none\" stroke-width=\"0\"/><circle cx=\"103\" cy=\"93\" r=\"13\" fill=\"#FFFFFF\" stroke=\"none\" stroke-width=\"0\"/><circle cx=\"177\" cy=\"93\" r=\"13\" fill=\"#FFFFFF\" stroke=\"none\" stroke-width=\"0\"/><circle cx=\"104\" cy=\"94\" r=\"8\" fill=\"#3A1D0C\"/><circle cx=\"107\" cy=\"91\" r=\"2.6666666666666665\" fill=\"#FFFFFF\"/><circle cx=\"176\" cy=\"94\" r=\"8\" fill=\"#3A1D0C\"/><circle cx=\"179\" cy=\"91\" r=\"2.6666666666666665\" fill=\"#FFFFFF\"/><path d=\"M128 117Q140 110 152 117Q148 130 140 131Q132 130 128 117Z\" fill=\"#3A1D0C\" stroke=\"none\" stroke-width=\"0\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M140 130v6M122 137q9 12 18 0q9 12 18 0\" fill=\"none\" stroke=\"#3A1D0C\" stroke-width=\"4\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><circle cx=\"62\" cy=\"130\" r=\"12\" fill=\"#FF7F7F\" opacity=\".6\"/><circle cx=\"218\" cy=\"130\" r=\"12\" fill=\"#FF7F7F\" opacity=\".6\"/></svg><div class=\"pg-card__face\"><div class=\"pg-card__n\">__XP__</div><div class=\"pg-card__l\">puntos XP</div></div></div></div>\n<section class=\"pg-sec\"><h2>Lo que más practicas</h2><div class=\"pg-row\"><div class=\"pg-card\"><svg class=\"pg-art\" aria-hidden=\"true\" viewBox=\"-34 -22 348 418\"><path d=\"M40 110L34 14L112 72Z\" fill=\"#C9B8FF\" stroke=\"#7C5FD6\" stroke-width=\"7\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M240 110L246 14L168 72Z\" fill=\"#C9B8FF\" stroke=\"#7C5FD6\" stroke-width=\"7\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><ellipse cx=\"14\" cy=\"252\" rx=\"30\" ry=\"84\" transform=\"rotate(16 14 252)\" fill=\"#6A48C8\" stroke=\"#7C5FD6\" stroke-width=\"7\"/><ellipse cx=\"266\" cy=\"252\" rx=\"30\" ry=\"84\" transform=\"rotate(-16 266 252)\" fill=\"#6A48C8\" stroke=\"#7C5FD6\" stroke-width=\"7\"/><path d=\"M140 58C232 58 272 120 272 220C272 330 232 374 140 374C48 374 8 330 8 220C8 120 48 58 140 58Z\" fill=\"#C9B8FF\" stroke=\"#7C5FD6\" stroke-width=\"8\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M140 156C214 150 250 190 246 262C242 340 200 358 140 358C80 358 38 340 34 262C30 190 66 150 140 156Z\" fill=\"#FFF8EC\" stroke=\"none\" stroke-width=\"0\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><circle cx=\"94\" cy=\"102\" r=\"44\" fill=\"#FFFFFF\" stroke=\"#7C5FD6\" stroke-width=\"7\"/><circle cx=\"186\" cy=\"102\" r=\"44\" fill=\"#FFFFFF\" stroke=\"#7C5FD6\" stroke-width=\"7\"/><circle cx=\"96\" cy=\"104\" r=\"19\" fill=\"#3A1D0C\"/><circle cx=\"99\" cy=\"101\" r=\"6.333333333333333\" fill=\"#FFFFFF\"/><circle cx=\"184\" cy=\"104\" r=\"19\" fill=\"#3A1D0C\"/><circle cx=\"187\" cy=\"101\" r=\"6.333333333333333\" fill=\"#FFFFFF\"/><path d=\"M122 134L158 134L140 160Z\" fill=\"#FFB02E\" stroke=\"#B86E00\" stroke-width=\"5\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><ellipse cx=\"82\" cy=\"368\" rx=\"40\" ry=\"20\" transform=\"rotate(0 82 368)\" fill=\"#FFB02E\" stroke=\"#7C5FD6\" stroke-width=\"7\"/><ellipse cx=\"198\" cy=\"368\" rx=\"40\" ry=\"20\" transform=\"rotate(0 198 368)\" fill=\"#FFB02E\" stroke=\"#7C5FD6\" stroke-width=\"7\"/></svg><div class=\"pg-card__face\"><div class=\"pg-card__t\">Tarjetas</div><div class=\"pg-stars\" role=\"img\" aria-label=\"3 de 3 estrellas\"><svg aria-hidden=\"true\" viewBox=\"0 0 48 48\" width=\"34\" height=\"34\"><path d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#FFC21A\" stroke=\"#C98A00\" stroke-width=\"3\" stroke-linejoin=\"round\"/></svg><svg aria-hidden=\"true\" viewBox=\"0 0 48 48\" width=\"34\" height=\"34\"><path d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#FFC21A\" stroke=\"#C98A00\" stroke-width=\"3\" stroke-linejoin=\"round\"/></svg><svg aria-hidden=\"true\" viewBox=\"0 0 48 48\" width=\"34\" height=\"34\"><path d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#FFC21A\" stroke=\"#C98A00\" stroke-width=\"3\" stroke-linejoin=\"round\"/></svg></div><div>3 minutos</div></div></div><div class=\"pg-card\"><svg class=\"pg-art\" aria-hidden=\"true\" viewBox=\"-34 -22 348 418\"><ellipse cx=\"22\" cy=\"120\" rx=\"54\" ry=\"76\" transform=\"rotate(-8 22 120)\" fill=\"#9FD6FF\" stroke=\"#2F7FC4\" stroke-width=\"7\"/><ellipse cx=\"258\" cy=\"120\" rx=\"54\" ry=\"76\" transform=\"rotate(8 258 120)\" fill=\"#9FD6FF\" stroke=\"#2F7FC4\" stroke-width=\"7\"/><ellipse cx=\"22\" cy=\"120\" rx=\"30\" ry=\"50\" transform=\"rotate(-8 22 120)\" fill=\"#FFC2CF\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"258\" cy=\"120\" rx=\"30\" ry=\"50\" transform=\"rotate(8 258 120)\" fill=\"#FFC2CF\" stroke=\"none\" stroke-width=\"0\"/><path d=\"M140 58C232 58 272 120 272 220C272 330 232 374 140 374C48 374 8 330 8 220C8 120 48 58 140 58Z\" fill=\"#9FD6FF\" stroke=\"#2F7FC4\" stroke-width=\"8\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M140 156C214 150 250 190 246 262C242 340 200 358 140 358C80 358 38 340 34 262C30 190 66 150 140 156Z\" fill=\"#FFF8EC\" stroke=\"none\" stroke-width=\"0\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><ellipse cx=\"82\" cy=\"368\" rx=\"40\" ry=\"20\" transform=\"rotate(0 82 368)\" fill=\"#9FD6FF\" stroke=\"#2F7FC4\" stroke-width=\"7\"/><ellipse cx=\"198\" cy=\"368\" rx=\"40\" ry=\"20\" transform=\"rotate(0 198 368)\" fill=\"#9FD6FF\" stroke=\"#2F7FC4\" stroke-width=\"7\"/><path d=\"M122 104C120 150 108 170 80 160C66 156 60 170 74 180C122 204 160 166 158 104Z\" fill=\"#9FD6FF\" stroke=\"#2F7FC4\" stroke-width=\"7\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M108 164l14 10M120 146l18 6\" fill=\"none\" stroke=\"#2F7FC4\" stroke-width=\"4\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><circle cx=\"88\" cy=\"92\" r=\"13\" fill=\"#3A1D0C\"/><circle cx=\"91\" cy=\"89\" r=\"4.333333333333333\" fill=\"#FFFFFF\"/><circle cx=\"192\" cy=\"92\" r=\"13\" fill=\"#3A1D0C\"/><circle cx=\"195\" cy=\"89\" r=\"4.333333333333333\" fill=\"#FFFFFF\"/><circle cx=\"62\" cy=\"130\" r=\"12\" fill=\"#FF7F7F\" opacity=\".6\"/><circle cx=\"218\" cy=\"130\" r=\"12\" fill=\"#FF7F7F\" opacity=\".6\"/></svg><div class=\"pg-card__face\"><div class=\"pg-card__t\">Aprender</div><div class=\"pg-stars\" role=\"img\" aria-label=\"2 de 3 estrellas\"><svg aria-hidden=\"true\" viewBox=\"0 0 48 48\" width=\"34\" height=\"34\"><path d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#FFC21A\" stroke=\"#C98A00\" stroke-width=\"3\" stroke-linejoin=\"round\"/></svg><svg aria-hidden=\"true\" viewBox=\"0 0 48 48\" width=\"34\" height=\"34\"><path d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#FFC21A\" stroke=\"#C98A00\" stroke-width=\"3\" stroke-linejoin=\"round\"/></svg><svg aria-hidden=\"true\" viewBox=\"0 0 48 48\" width=\"34\" height=\"34\"><path d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#FFFFFF\" stroke=\"#C98A00\" stroke-width=\"3\" stroke-linejoin=\"round\"/></svg></div><div>2 minutos</div></div></div><div class=\"pg-card\"><svg class=\"pg-art\" aria-hidden=\"true\" viewBox=\"-34 -22 348 418\"><path d=\"M236 330C320 340 330 220 280 180C282 240 250 260 224 268Z\" fill=\"#FF9A3D\" stroke=\"#B9500A\" stroke-width=\"7\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M280 180C306 202 314 232 308 256C290 240 282 222 280 180Z\" fill=\"#FFFFFF\" stroke=\"#B9500A\" stroke-width=\"7\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M30 140L22 6L124 70Z\" fill=\"#FF9A3D\" stroke=\"#B9500A\" stroke-width=\"7\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M250 140L258 6L156 70Z\" fill=\"#FF9A3D\" stroke=\"#B9500A\" stroke-width=\"7\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M44 92L40 36L86 68Z\" fill=\"#4A2511\" stroke=\"none\" stroke-width=\"0\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M236 92L240 36L194 68Z\" fill=\"#4A2511\" stroke=\"none\" stroke-width=\"0\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M140 58C232 58 272 120 272 220C272 330 232 374 140 374C48 374 8 330 8 220C8 120 48 58 140 58Z\" fill=\"#FF9A3D\" stroke=\"#B9500A\" stroke-width=\"8\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M140 156C214 150 250 190 246 262C242 340 200 358 140 358C80 358 38 340 34 262C30 190 66 150 140 156Z\" fill=\"#FFF8EC\" stroke=\"none\" stroke-width=\"0\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><ellipse cx=\"82\" cy=\"368\" rx=\"40\" ry=\"20\" transform=\"rotate(0 82 368)\" fill=\"#4A2511\" stroke=\"#B9500A\" stroke-width=\"7\"/><ellipse cx=\"198\" cy=\"368\" rx=\"40\" ry=\"20\" transform=\"rotate(0 198 368)\" fill=\"#4A2511\" stroke=\"#B9500A\" stroke-width=\"7\"/><path d=\"M14 168C30 108 84 96 140 136C196 96 250 108 266 168C220 142 180 164 140 164C100 164 60 142 14 168Z\" fill=\"#FFFFFF\" stroke=\"none\" stroke-width=\"0\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><circle cx=\"98\" cy=\"94\" r=\"12\" fill=\"#3A1D0C\"/><circle cx=\"101\" cy=\"91\" r=\"4.0\" fill=\"#FFFFFF\"/><circle cx=\"182\" cy=\"94\" r=\"12\" fill=\"#3A1D0C\"/><circle cx=\"185\" cy=\"91\" r=\"4.0\" fill=\"#FFFFFF\"/><path d=\"M128 117Q140 110 152 117Q148 130 140 131Q132 130 128 117Z\" fill=\"#3A1D0C\" stroke=\"none\" stroke-width=\"0\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M140 130v6M122 137q9 12 18 0q9 12 18 0\" fill=\"none\" stroke=\"#3A1D0C\" stroke-width=\"4\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><circle cx=\"62\" cy=\"130\" r=\"12\" fill=\"#FF7F7F\" opacity=\".6\"/><circle cx=\"218\" cy=\"130\" r=\"12\" fill=\"#FF7F7F\" opacity=\".6\"/></svg><div class=\"pg-card__face\"><div class=\"pg-card__t\">Practicar</div><div class=\"pg-stars\" role=\"img\" aria-label=\"1 de 3 estrellas\"><svg aria-hidden=\"true\" viewBox=\"0 0 48 48\" width=\"34\" height=\"34\"><path d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#FFC21A\" stroke=\"#C98A00\" stroke-width=\"3\" stroke-linejoin=\"round\"/></svg><svg aria-hidden=\"true\" viewBox=\"0 0 48 48\" width=\"34\" height=\"34\"><path d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#FFFFFF\" stroke=\"#C98A00\" stroke-width=\"3\" stroke-linejoin=\"round\"/></svg><svg aria-hidden=\"true\" viewBox=\"0 0 48 48\" width=\"34\" height=\"34\"><path d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#FFFFFF\" stroke=\"#C98A00\" stroke-width=\"3\" stroke-linejoin=\"round\"/></svg></div><div>1 minuto</div></div></div></div></section>\n<section class=\"pg-sec\"><h2>Mi semana</h2><div class=\"pg-week\"><div class=\"pg-day\"><span class=\"pg-day__d\"></span><span>Sáb</span></div><div class=\"pg-day\"><span class=\"pg-day__d\"></span><span>Dom</span></div><div class=\"pg-day\"><span class=\"pg-day__d\"></span><span>Lun</span></div><div class=\"pg-day\"><span class=\"pg-day__d\"></span><span>Mar</span></div><div class=\"pg-day\"><span class=\"pg-day__d\"></span><span>Mié</span></div><div class=\"pg-day\"><span class=\"pg-day__d\"></span><span>Jue</span></div><div class=\"pg-day\"><span class=\"pg-day__d on\"><svg aria-hidden=\"true\" viewBox=\"0 0 48 48\" width=\"34\" height=\"34\"><path d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#FFE25C\"/></svg></span><span>Vie</span></div></div><p class=\"pg-week__p\">¡Hoy ganaste tu estrella!</p></section>\n<section class=\"pg-sec\"><h2>Mis medallas</h2><ul class=\"pg-medals\"><li class=\"pg-medal\"><svg aria-hidden=\"true\" viewBox=\"0 0 90 104\" width=\"90\" height=\"104\"><path d=\"M24 62L14 100l17-8 10 12 6-36ZM66 62l10 38-17-8-10 12-6-36Z\" fill=\"#E4D8CB\"/><circle cx=\"45\" cy=\"42\" r=\"38\" fill=\"#F1E8DE\" stroke=\"#CDBBA8\" stroke-width=\"5\"/><path transform=\"translate(21 18)\" d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#CDBBA8\"/></svg><strong class=\"pg-medal__n\">Primer paso</strong><span class=\"pg-medal__s\">Por descubrir</span></li><li class=\"pg-medal\"><svg aria-hidden=\"true\" viewBox=\"0 0 90 104\" width=\"90\" height=\"104\"><path d=\"M24 62L14 100l17-8 10 12 6-36ZM66 62l10 38-17-8-10 12-6-36Z\" fill=\"#E4D8CB\"/><circle cx=\"45\" cy=\"42\" r=\"38\" fill=\"#F1E8DE\" stroke=\"#CDBBA8\" stroke-width=\"5\"/><path transform=\"translate(21 18)\" d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#CDBBA8\"/></svg><strong class=\"pg-medal__n\">Primer quiz</strong><span class=\"pg-medal__s\">Por descubrir</span></li><li class=\"pg-medal\"><svg aria-hidden=\"true\" viewBox=\"0 0 90 104\" width=\"90\" height=\"104\"><path d=\"M24 62L14 100l17-8 10 12 6-36ZM66 62l10 38-17-8-10 12-6-36Z\" fill=\"#E4D8CB\"/><circle cx=\"45\" cy=\"42\" r=\"38\" fill=\"#F1E8DE\" stroke=\"#CDBBA8\" stroke-width=\"5\"/><path transform=\"translate(21 18)\" d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#CDBBA8\"/></svg><strong class=\"pg-medal__n\">Mente curiosa</strong><span class=\"pg-medal__s\">Por descubrir</span></li><li class=\"pg-medal\"><svg aria-hidden=\"true\" viewBox=\"0 0 90 104\" width=\"90\" height=\"104\"><path d=\"M24 62L14 100l17-8 10 12 6-36ZM66 62l10 38-17-8-10 12-6-36Z\" fill=\"#FF6A5A\"/><circle cx=\"45\" cy=\"42\" r=\"38\" fill=\"#FFC21A\" stroke=\"#C98A00\" stroke-width=\"5\"/><path transform=\"translate(21 18)\" d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#FFFFFF\"/></svg><strong class=\"pg-medal__n\">Explorador</strong><span class=\"pg-medal__s\">¡Ganada!</span></li><li class=\"pg-medal\"><svg aria-hidden=\"true\" viewBox=\"0 0 90 104\" width=\"90\" height=\"104\"><path d=\"M24 62L14 100l17-8 10 12 6-36ZM66 62l10 38-17-8-10 12-6-36Z\" fill=\"#E4D8CB\"/><circle cx=\"45\" cy=\"42\" r=\"38\" fill=\"#F1E8DE\" stroke=\"#CDBBA8\" stroke-width=\"5\"/><path transform=\"translate(21 18)\" d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#CDBBA8\"/></svg><strong class=\"pg-medal__n\">Gran memoria</strong><span class=\"pg-medal__s\">Por descubrir</span></li><li class=\"pg-medal\"><svg aria-hidden=\"true\" viewBox=\"0 0 90 104\" width=\"90\" height=\"104\"><path d=\"M24 62L14 100l17-8 10 12 6-36ZM66 62l10 38-17-8-10 12-6-36Z\" fill=\"#E4D8CB\"/><circle cx=\"45\" cy=\"42\" r=\"38\" fill=\"#F1E8DE\" stroke=\"#CDBBA8\" stroke-width=\"5\"/><path transform=\"translate(21 18)\" d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#CDBBA8\"/></svg><strong class=\"pg-medal__n\">Constancia</strong><span class=\"pg-medal__s\">Por descubrir</span></li><li class=\"pg-medal\"><svg aria-hidden=\"true\" viewBox=\"0 0 90 104\" width=\"90\" height=\"104\"><path d=\"M24 62L14 100l17-8 10 12 6-36ZM66 62l10 38-17-8-10 12-6-36Z\" fill=\"#E4D8CB\"/><circle cx=\"45\" cy=\"42\" r=\"38\" fill=\"#F1E8DE\" stroke=\"#CDBBA8\" stroke-width=\"5\"/><path transform=\"translate(21 18)\" d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#CDBBA8\"/></svg><strong class=\"pg-medal__n\">500 XP</strong><span class=\"pg-medal__s\">Por descubrir</span></li><li class=\"pg-medal\"><svg aria-hidden=\"true\" viewBox=\"0 0 90 104\" width=\"90\" height=\"104\"><path d=\"M24 62L14 100l17-8 10 12 6-36ZM66 62l10 38-17-8-10 12-6-36Z\" fill=\"#E4D8CB\"/><circle cx=\"45\" cy=\"42\" r=\"38\" fill=\"#F1E8DE\" stroke=\"#CDBBA8\" stroke-width=\"5\"/><path transform=\"translate(21 18)\" d=\"M24 3l6 13 14 2-10 10 2 15-12-7-12 7 2-15L4 18l14-2Z\" fill=\"#CDBBA8\"/></svg><strong class=\"pg-medal__n\">Quiz perfecto</strong><span class=\"pg-medal__s\">Por descubrir</span></li></ul></section>\n<section class=\"pg-sec\"><div class=\"pg-cta__wrap\"><img class=\"pg-cta__img\" src=\"/static/assets/progreso/d71.webp\" alt=\"Allen avanzando hacia la meta\"><div class=\"pg-cta__txt\"><h2 class=\"pg-cta__h\">Tu siguiente aventura</h2><p class=\"pg-cta__p\">Haz tu primer quiz y gana otra medalla.</p><a href=\"#practicar\" class=\"pg-cta\">¡Hacer mi quiz!</a></div></div></section>\n</main>\n</div></div>";
async function progresoPage(){
 const p=await api('/progress?profile_id='+state.profile);
 const name=profile().name||'';
 const minutes=Number(p.minutes)||0,streak=Number(p.streak)||0,xp=Number(p.xp)||0;
 const box=document.createElement('div');
 box.innerHTML=PROGRESO_HTML;
 box.querySelector('h1').innerHTML='¡Vas muy bien,<br>'+esc(name)+'!';
 const numbers=box.querySelectorAll('.pg-card__n');
 numbers[0].textContent=String(minutes);
 numbers[1].textContent=String(streak);
 numbers[2].textContent=String(xp);
 const model=await api('/continuity?profile_id='+state.profile);
 const evidence=model.mastery||[];
 const mastered=evidence.filter(row=>row.mastery_score>=80).length;
 box.insertAdjacentHTML('beforeend',`<section class="panel learning-evidence">
  <h2>PANORAMA DE APRENDIZAJE</h2>
  ${evidence.length?`<span class="v4-mastery-donut" data-mastery-strong="${mastered}" data-mastery-total="${evidence.length}">${mastered}/${evidence.length}</span>`:''}
  <p>En los ${evidence.length} temas mostrados · Temas dominados: ${mastered} · Por reforzar: ${evidence.length-mastered}</p>
  ${masteryPanel(model)}${reviewPanel(model)}
  <h2>ACTIVIDAD RECIENTE</h2>
  ${continuityPanel(model)}${recommendationPanel(model)}
 </section>`);
 return box.innerHTML;
}
function bindProgress(){
 content.querySelectorAll('.pg-cta[href^="#"]').forEach(a=>a.onclick=e=>{e.preventDefault();go(decodeURIComponent(a.getAttribute('href').slice(1)));});
}

async function settingsPage(){const health=await api('/health'),license=await api('/license/status'),s=state.settings,p=profile();return heading('A tu manera','Tu perfil, tu espacio y el cerebro local de Allen.')+`
 <section class="panel license-settings"><div class="row spaced"><div><span class="eyebrow">LICENCIA OFFLINE</span><h2>Licencia y suscripción</h2></div><span class="pill ${license.active?'green':''}">${license.active?'ACTIVA':'REQUIERE RENOVACIÓN'}</span></div>
 <div class="license-summary"><div><span>Cliente</span><b>${esc(license.customer||'—')}</b></div><div><span>Plan</span><b>${esc(license.plan||'—')}</b></div><div><span>Licencia</span><b>${esc(license.license_id||'—')}</b></div><div><span>Válida hasta</span><b>${esc(licenseDate(license.valid_until))}</b></div><div><span>Días restantes</span><b>${license.days_remaining??'—'}</b></div><div><span>Perfiles</span><b>Sin límite</b></div></div>
 <div class="license-machine compact"><span>MACHINE ID</span><code>${esc(license.machine_id||'—')}</code></div>
 <div class="row"><label class="button-like">Importar renovación<input id="license-renew-file" type="file" accept=".license,application/json" hidden></label></div>
 <p id="license-renew-feedback" class="muted">Renovar no requiere reinstalar ALLEN y no elimina ningún dato.</p></section>
 <div class="panel"><h2>Tu perfil local</h2><form id="profile-form" class="stack"><div class="field-grid"><label>Nombre o apodo<input id="profile-name" maxlength="40" value="${esc(p.name)}" required></label>${field('Nivel educativo','profile-level',levels,p.level)}<label>Edad (opcional)<input type="number" id="profile-age" min="5" max="120" value="${p.age??''}"></label>${field('Avatar','profile-avatar',['🐵','🦊','🐼','🐸','🦉'],p.avatar)}</div><div class="row"><button class="primary">Guardar perfil</button><button type="button" id="add-profile">Crear otro perfil con estos datos</button></div></form></div>
 <div class="panel"><h2>Preferencias del dispositivo</h2><p class="muted">Conecta el cerebro de Allen en este dispositivo. No hace falta una cuenta ni una API de pago.</p><form id="settings-form" class="stack"><details class="advanced"><summary>Avanzado · modelo local</summary><div class="field-grid"><label>Dirección local<input id="ai-server" value="${esc(s.ai_server)}" required></label><label>Modelo (vacío = detectar automáticamente)<input id="model" value="${esc(s.model)}" maxlength="200" list="models"><datalist id="models">${options(state.model?.models||[])}</datalist></label><label>Creatividad · 0 a 1.5<input id="temperature" type="number" min="0" max="1.5" step="0.1" value="${s.temperature}" required></label><label>Contexto · 2048 a 32768<input id="context" type="number" min="2048" max="32768" value="${s.context_size}" required></label><label>Respuesta máxima · 64 a 4096 tokens<input id="max-tokens" type="number" min="64" max="4096" value="${s.max_tokens}" required></label></div><p class="muted">El contexto también debe configurarse al iniciar llama.cpp con -c. Elegir un nombre aquí no descarga ni carga otro modelo.</p><label class="check"><input id="demo" type="checkbox" ${s.demo?'checked':''}>Usar siempre modo demo</label></details><div class="field-grid">${field('Rendimiento de la IA','performance',['Rápido','Equilibrado','Detallado'],s.performance||'Equilibrado')}<label>Conservar conversaciones (días)<input id="retention" type="number" min="1" max="90" value="${s.retention_days}" required></label></div><div class="row"><label class="check"><input id="save-history" type="checkbox" ${s.save_history?'checked':''}>Guardar historial</label></div><h2>Accesibilidad</h2><div class="field-grid">${field('Tamaño del texto','font-size',['normal','grande','muy grande'],s.font_size)}<label class="check"><input id="contrast" type="checkbox" ${s.high_contrast?'checked':''}>Alto contraste</label></div><div><button class="primary">Guardar configuración</button></div></form></div>
 <section class="panel"><div class="row spaced"><h2>Todo en su lugar</h2><button id="refresh-status">Comprobar conexión</button></div><p>✓ Aplicación funcionando &nbsp; ✓ Base de datos disponible</p><p>✓ Biblioteca: ${health.library} lecturas locales</p><p id="model-health">${esc(state.model?.state||'Comprobando…')}</p>${state.model?.metrics?.time_to_first_token!=null?`<p class="muted">Rendimiento local · primera respuesta: ${state.model.metrics.time_to_first_token}s · generación: ~${state.model.metrics.estimated_tokens_per_second??'—'} tok/s estimados · modo ${esc(state.model.metrics.mode||'Equilibrado')}</p>`:''}<p class="muted">${navigator.onLine?'Red disponible según el navegador; acceso a Internet no comprobado.':'Sin conexión de red según el navegador.'} No hacemos peticiones externas para comprobarlo.</p><p class="muted">Estas preferencias se comparten en este dispositivo.</p></section>
 <section class="panel cloud-account-panel"><div class="row spaced"><div><span class="eyebrow">CUENTA Y SINCRONIZACIÓN</span><h2>Una copia cifrada en la nube</h2></div><span id="cloud-account-state" class="pill">Sin iniciar sesión</span></div><p class="muted">${cloudRuntimeRequired?'La versión alojada guarda automáticamente tu base cifrada en Supabase mientras usas la cuenta. Puedes crear además un respaldo cifrado con una contraseña propia.':'Tu progreso sigue guardado localmente. Inicia sesión solo cuando quieras guardar una copia cifrada de todos los perfiles en tu cuenta ALLEN.'} El correo y la contraseña de cifrado no se guardan en este dispositivo ni se suben con la copia.</p><form id="cloud-auth-form" class="stack"><div class="field-grid"><label>Correo electrónico<input id="cloud-email" type="email" autocomplete="email" maxlength="254" required></label><label>Contraseña de la cuenta<input id="cloud-account-password" type="password" autocomplete="current-password" minlength="8" maxlength="128" required></label></div><div class="row"><button type="button" id="cloud-sign-in" class="primary">Iniciar sesión</button><button type="button" id="cloud-sign-up">Crear cuenta</button><button type="button" id="cloud-sign-out" hidden>Cerrar sesión</button></div></form><label class="cloud-passphrase">Contraseña para cifrar la copia (mínimo 12 caracteres)<input id="cloud-backup-password" type="password" autocomplete="new-password" minlength="12" maxlength="128"></label><div class="row"><button type="button" id="cloud-save" class="primary" disabled>Guardar copia cifrada</button><button type="button" id="cloud-restore" disabled>Restaurar desde la nube</button></div><p id="cloud-feedback" class="muted" role="status" aria-live="polite">La copia solo se envía cuando eliges guardar. Para restaurarla necesitarás esta contraseña.</p></section>
 <section class="panel"><div class="row spaced"><div><span class="eyebrow">RESPALDO LOCAL</span><h2>Tu progreso también puede viajar contigo.</h2></div><img src="/static/assets/allen-progress.svg" alt="" class="settings-visual progress-visual"></div><p>Exporta perfiles, progreso, conversaciones, cursos y demás datos a un respaldo cifrado con contraseña (AES-256-GCM). No incluye secretos de licencia.</p><div class="row"><button id="backup-export">Exportar mis datos</button><label class="button-like">Importar respaldo<input id="backup-import" type="file" accept=".allenbackup,.json,application/json" hidden></label></div><div id="backup-summary" class="muted"></div></section>
 <section class="panel reliability-panel v3-recovery"><div class="row spaced"><div><span class="eyebrow">PROTECCIÓN DE DATOS</span><h2>Estado de tus datos locales</h2><p>ALLEN crea copias seguras antes de cambios importantes para que puedas volver atrás si algo sale mal.</p></div><img src="/static/assets/allen-checklist-official.svg" alt="" class="settings-visual recovery-visual"></div><div class="recovery-primary-actions"><button id="db-diagnose" class="primary">Comprobar estado</button><button id="db-snapshot">Crear copia segura ahora</button></div><div id="db-health" class="recovery-status muted">Todavía no se ha comprobado el estado de la base.</div><details class="advanced recovery-advanced"><summary>Copias anteriores y detalles técnicos</summary><p class="muted">Aquí puedes restaurar snapshots locales y consultar la información técnica de SQLite.</p><div class="row"><select id="recovery-snapshot" aria-label="Snapshot de recuperación"><option value="">Selecciona una copia</option></select><button id="db-restore" class="danger">Restaurar copia</button></div></details></section>`;}
async function profilePage(){
 const progress=await api('/progress?profile_id='+state.profile);
 const html=await settingsPage();const doc=document.createElement('div');doc.innerHTML=html;
 const interests=profile().memory?.interests||[];
 return heading('Tu espacio, a tu manera','Un perfil local para adaptar nivel, intereses y ritmo de aprendizaje.')+`
 <section class="v2-profile-hero">
  <div class="v2-profile-identity">${studentAvatar()}<div><span class="eyebrow">PERFIL LOCAL</span><h2>${esc(profile().name)}</h2><p>${esc(profile().level)}</p></div></div>
  <img src="/static/assets/allen-study.svg" alt="Allen estudiando">
  <div><span class="eyebrow">INTERESES</span><div class="v2-interest-tags">${interests.length?interests.map(x=>`<span>${esc(x)}</span>`).join(''):'<span>Añade intereses para personalizar tus sugerencias</span>'}</div></div>
 <section class="panel v2-danger-zone"><div class="row spaced"><div><span class="eyebrow">ZONA DE PELIGRO</span><h2>Eliminar este perfil</h2><p class="muted">Se borran el nombre, el progreso y las conversaciones de este dispositivo. Allen volverá a pedir tu nombre.</p></div><button type="button" id="delete-profile" class="danger">Eliminar perfil</button></div></section>`+doc.querySelector('#profile-form').parentElement.outerHTML+memoryForm(profile().memory)+`
 <section class="panel"><div class="row spaced"><div><span class="eyebrow">TU CAMINO</span><h2>Aprendizaje personal, sin rankings.</h2></div><button data-page="Progreso">Ver progreso completo</button></div><p>Nivel actual: <b>${esc(progress.level)}</b></p>${stats(progress)}<p class="muted">Tus perfiles viven en este dispositivo. La cuenta en la nube es opcional y solo guarda una copia cifrada cuando tú lo pides.</p></section>`;
}
function bindProfile(){bindSettings();bindMemory();
 if($('#delete-profile'))$('#delete-profile').onclick=()=>{
  if(!confirm('¿Eliminar el perfil '+profile().name+' y todos sus datos? Allen volverá a pedir tu nombre.'))return;
  guarded(async()=>{
   await api('/profiles/'+state.profile,'DELETE');
   try{localStorage.removeItem('allen-active-profile');localStorage.removeItem('allen-named');}catch{}
   try{sessionStorage.clear();}catch{}
   location.replace('/welcome');
  });
 };
}
function bindSettings(){
 if($('#license-renew-file'))$('#license-renew-file').onchange=e=>guarded(async()=>{
  const file=e.target.files?.[0];if(!file)return;
  const box=$('#license-renew-feedback');box.textContent='Verificando renovación…';
  const result=await api('/license/activate','POST',{content:await file.text()});
  state.license=result;box.textContent='Licencia renovada hasta '+licenseDate(result.valid_until)+'.';toast('Licencia renovada.');
  setTimeout(()=>render(),700);
 });
 function profileData(){return {name:$('#profile-name').value,age:$('#profile-age').value?Number($('#profile-age').value):null,level:$('#profile-level').value,avatar:$('#profile-avatar').value};}
 async function saveProfile(create){const p=await api('/profiles'+(create?'':'/'+state.profile),create?'POST':'PUT',profileData());if(create){state.profiles.push(p);chat={messages:[],id:null,controller:null};quiz=null;}else state.profiles=state.profiles.map(old=>old.id===p.id?p:old);state.profile=p.id;updateProfiles();toast('Perfil guardado.');render();}
 if($('#profile-form'))$('#profile-form').onsubmit=e=>{e.preventDefault();guarded(()=>saveProfile(false));};if($('#add-profile'))$('#add-profile').onclick=()=>{if($('#profile-form').reportValidity())guarded(()=>saveProfile(true));};
 if($('#settings-form'))$('#settings-form').onsubmit=e=>{e.preventDefault();guarded(async()=>{state.settings=await api('/settings','PUT',{...state.settings,ai_server:$('#ai-server').value,model:$('#model').value,temperature:Number($('#temperature').value),context_size:Number($('#context').value),max_tokens:Number($('#max-tokens').value),retention_days:Number($('#retention').value),demo:$('#demo').checked,save_history:$('#save-history').checked,font_size:$('#font-size').value,high_contrast:$('#contrast').checked,performance:$('#performance').value});if(!state.settings.save_history)chat.id=null;applyAppearance();state.model=await api('/model/status');toast('Configuración guardada.');render();});};
 if($('#refresh-status'))$('#refresh-status').onclick=()=>guarded(async()=>{state.model=await api('/model/status');$('#model-health').textContent=state.model.state;toast(state.model.state);});
 if($('#backup-export'))$('#backup-export').onclick=()=>guarded(async()=>{if(!(await ensureTeacherAccess()))return;const password=prompt('Crea una contraseña para cifrar este respaldo (mínimo 8 caracteres).');if(!password)return;if(password.length<8)throw new Error('La contraseña debe tener al menos 8 caracteres.');const confirmPassword=prompt('Confirma la contraseña del respaldo.');if(password!==confirmPassword)throw new Error('Las contraseñas no coinciden.');const data=await api('/backup/export-encrypted','POST',{profile_id:state.profile,password});const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='allen-backup-'+new Date().toISOString().slice(0,10)+'.allenbackup';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('Respaldo cifrado creado. Guarda también su contraseña.');});
 if($('#backup-import'))$('#backup-import').onchange=e=>guarded(async()=>{if(!(await ensureTeacherAccess()))return;const file=e.target.files[0];if(!file)return;if(file.size>8000000)throw new Error('El respaldo es demasiado grande.');let data=JSON.parse(await file.text());if(data?.format==='allen-backup-encrypted'){const password=prompt('Contraseña del respaldo cifrado.');if(!password)return;data=await api('/backup/decrypt','POST',{password,envelope:data});}const summary=await api('/backup/validate','POST',data);$('#backup-summary').textContent=summary.profiles+' perfiles · '+summary.flashcards+' tarjetas · '+summary.plans+' planes · '+summary.adventures+' aventuras · '+(summary.courses||0)+' cursos';if(confirm('¿Restaurar este respaldo? Reemplazará los datos locales actuales.')){const restored=await api('/backup/restore','POST',data);toast('Respaldo restaurado. Snapshot de seguridad: '+(restored.safety_snapshot||'creado'));location.reload();}});
 const cloudFeedback=$('#cloud-feedback'),cloudState=$('#cloud-account-state');
 const updateCloudUI=()=>{if(!cloudState)return;cloudState.textContent=cloudSync.signedIn?`Conectado · ${cloudSync.email}`:'Sin iniciar sesión';$('#cloud-sign-in').hidden=cloudSync.signedIn;$('#cloud-sign-up').hidden=cloudSync.signedIn;$('#cloud-sign-out').hidden=!cloudSync.signedIn;$('#cloud-save').disabled=!cloudSync.signedIn;$('#cloud-restore').disabled=!cloudSync.signedIn;};
 updateCloudUI();
 const cloudAuth=async action=>guarded(async()=>{const email=$('#cloud-email').value.trim(),password=$('#cloud-account-password').value;if(!email||!password)throw new Error('Escribe tu correo y la contraseña de tu cuenta.');cloudFeedback.textContent='Conectando con Supabase Auth…';cloudFeedback.dataset.error='false';const message=action==='signup'?await cloudSync.signUp(email,password):await cloudSync.signIn(email,password);cloudFeedback.textContent=message;updateCloudUI();if(cloudSync.signedIn)$('#cloud-account-password').value='';});
 if($('#cloud-sign-in'))$('#cloud-sign-in').onclick=()=>cloudAuth('signin');
 if($('#cloud-sign-up'))$('#cloud-sign-up').onclick=()=>cloudAuth('signup');
 if($('#cloud-sign-out'))$('#cloud-sign-out').onclick=()=>guarded(async()=>{await cloudSync.signOut();cloudFeedback.textContent='Sesión cerrada. Los datos locales no se borraron.';updateCloudUI();});
 if($('#cloud-save'))$('#cloud-save').onclick=()=>guarded(async()=>{if(!cloudSync.signedIn)throw new Error('Inicia sesión primero.');if(!(await ensureTeacherAccess()))return;const password=$('#cloud-backup-password').value;if(password.length<12)throw new Error('Usa una contraseña de cifrado de al menos 12 caracteres.');cloudFeedback.textContent='Cifrando el respaldo en este dispositivo…';const envelope=await api('/backup/export-encrypted','POST',{profile_id:state.profile,password});await cloudSync.saveEncryptedBackup(envelope);$('#cloud-backup-password').value='';cloudFeedback.textContent='Copia cifrada guardada. Anota la contraseña de cifrado: ALLEN no la conserva ni puede recuperarla.';toast('Copia cifrada guardada en tu cuenta.');});
 if($('#cloud-restore'))$('#cloud-restore').onclick=()=>guarded(async()=>{if(!cloudSync.signedIn)throw new Error('Inicia sesión primero.');const row=await cloudSync.getEncryptedBackup();if(!row)throw new Error('Esta cuenta todavía no tiene una copia en la nube.');const password=$('#cloud-backup-password').value;if(password.length<12)throw new Error('Escribe la contraseña de cifrado de la copia.');cloudFeedback.textContent='Descifrando y validando la copia…';const data=await api('/backup/decrypt','POST',{envelope:row.snapshot.envelope,password});const summary=await api('/backup/validate','POST',data);if(!confirm(`La copia es del ${new Date(row.updated_at).toLocaleString('es-PA')}. Incluye ${summary.profiles} perfiles y ${summary.flashcards} tarjetas. Restaurarla reemplaza los datos locales actuales; se guardará un snapshot de seguridad. ¿Continuar?`))return;const restored=await api('/backup/restore','POST',data);$('#cloud-backup-password').value='';cloudFeedback.textContent='Copia restaurada. Recargando ALLEN…';toast('Copia de la nube restaurada.');location.reload();});
 async function refreshRecovery(){const report=await api('/system/integrity');const box=$('#db-health'),select=$('#recovery-snapshot');if(box)box.innerHTML='<b>'+(report.ok?'Base íntegra':'Requiere atención')+'</b> · schema v'+report.schema_version+' · '+Math.round((report.bytes||0)/1024)+' KB'+(report.foreign_key_issues?.length?' · '+report.foreign_key_issues.length+' problemas FK':'');if(select){select.innerHTML='<option value="">Selecciona un snapshot</option>'+(report.snapshots||[]).map(x=>'<option value="'+esc(x.name)+'">'+esc(x.name)+' · '+Math.round(x.bytes/1024)+' KB</option>').join('');}}
 if($('#db-diagnose'))$('#db-diagnose').onclick=()=>guarded(async()=>{await refreshRecovery();toast('Diagnóstico local completado.');});
 if($('#db-snapshot'))$('#db-snapshot').onclick=()=>guarded(async()=>{const r=await api('/system/recovery/snapshot','POST',{});await refreshRecovery();toast(r.snapshot?'Snapshot creado.':'No había datos que respaldar.');});
 if($('#db-restore'))$('#db-restore').onclick=()=>guarded(async()=>{const name=$('#recovery-snapshot').value;if(!name)throw new Error('Selecciona un snapshot.');if(confirm('¿Restaurar '+name+'? Allen creará primero una copia de seguridad del estado actual.')){await api('/system/recovery/restore','POST',{snapshot:name});toast('Snapshot restaurado. Recargando ALLEN…');location.reload();}});
 if($('#db-health'))refreshRecovery().catch(()=>{});
}
function privacyPage(){return heading('Tu aprendizaje te pertenece','Sin anuncios ni seguimiento. La copia cifrada en la nube es opcional.')+`<section class="panel reading"><h2>Allen funciona con tu cuenta.</h2><p>${cloudRuntimeRequired?'En la versión alojada, los datos de cada cuenta se guardan cifrados en Supabase. En escritorio, ALLEN sigue usando almacenamiento local y la copia en nube es opcional.':'El uso normal y el modelo local permanecen en este dispositivo. Si eliges guardar una copia, ALLEN cifra el respaldo antes de enviarlo a Supabase; la contraseña de cifrado no se guarda ni se transmite.'} No usamos anuncios, seguimiento ni fuentes externas.</p><h2>Tú eliges qué guardar</h2><p>${cloudRuntimeRequired?'La base de datos de esta cuenta está alojada en Supabase y separada por usuario.':'Tu información educativa permanece local.'} El historial se conserva ${state.settings.retention_days} días como máximo, con limpieza al iniciar o consultar conversaciones. Si desactivas «Guardar historial», se borran las conversaciones guardadas de todos los perfiles. La conversación en pantalla dura hasta recargar o limpiarla.</p><p>Los perfiles, resultados, tarjetas y progreso permanecen hasta que los elimines. En Windows se guardan en %LOCALAPPDATA%\\ALLEN, fuera de la carpeta del proyecto y de OneDrive. Quien tenga acceso a tu cuenta de Windows puede acceder a estos datos; los perfiles no son cuentas protegidas por contraseña.</p><h2>Aprender con cuidado</h2><p>Allen usa reglas educativas y filtros básicos. Pueden cometer errores o no detectar una pregunta peligrosa. No sustituyen la supervisión de una persona adulta ni un servicio de ayuda profesional. Para temas importantes, consulta a tu docente o una fuente de confianza.</p><h2>Sobre la conexión</h2><p>El navegador informa si hay red; no comprobamos Internet mediante servicios externos. La instalación inicial y la descarga del modelo sí requieren conexión. Después, los módulos locales funcionan sin ella.</p><button data-page="Configuración">Cambiar mis preferencias</button></section><section class="panel"><h2>Eliminar todos mis datos</h2><p class="muted">Elimina el perfil activo «${esc(profile().name)}», sus conversaciones, memoria educativa, respuestas guardadas, tarjetas, quizzes, sesiones y progreso. También se eliminan tus bibliotecas importadas. Los otros perfiles y las lecturas incluidas con ALLEN se conservan.</p><button class="danger" id="erase-profile">Eliminar todos mis datos de este perfil</button><p class="muted">No se pueden retirar copias de seguridad que hayas hecho por separado.</p></section>`;}
function bindPrivacy(){$('#erase-profile').onclick=()=>{if(confirm('¿Eliminar definitivamente el perfil '+profile().name+' y todos sus datos?'))guarded(async()=>{await api('/profiles/'+state.profile,'DELETE');chat={messages:[],id:null,controller:null};quiz=null;try{localStorage.removeItem('allen-active-profile');}catch{};location.replace('/welcome');});};}

async function saveMemory(values){const memory=await api('/memory?profile_id='+state.profile);const saved=await api('/memory?profile_id='+state.profile,'PUT',{preferences:memory.preferences,interests:memory.interests,daily_goal:memory.daily_goal,...values});profile().memory=saved;return saved;}
function bindMemory(){const form=$('#learning-preferences');if(!form)return;form.onsubmit=e=>{e.preventDefault();guarded(async()=>{await saveMemory({preferences:[...form.querySelectorAll('[name=preference]:checked')].map(el=>el.value),interests:$('#learning-interests').value.split(',').map(s=>s.trim()).filter(Boolean)});toast('Tus preferencias quedaron guardadas en este dispositivo.');});};$('#forget-learning').onclick=()=>{if(confirm('¿Borrar intereses, preferencias, temas y objetivo? Tu nombre y conversaciones se conservan.'))guarded(async()=>{profile().memory=await api('/memory?profile_id='+state.profile,'DELETE');render();});};}
function bindSaved(){content.querySelectorAll('[data-delete-saved]').forEach(b=>b.onclick=()=>{if(confirm('¿Quitar esta respuesta de tus guardados?'))guarded(async()=>{await api('/saved/'+b.dataset.deleteSaved+'?profile_id='+state.profile,'DELETE');render();});});}
async function guarded(fn){try{return await fn();}catch(error){toast(error.message||'Algo no salió bien. Inténtalo de nuevo.');}}
async function bootstrap(){
 const data=await api('/bootstrap');
 setToken(data.token);
 state.license=data.license||null;
 state.profiles=data.profiles||[];
 state.settings=data.settings||{};
 state.catalog=data.catalog||{};
 const teacherLink=document.querySelector('#who-menu [data-page="Teacher Studio"]');
 if(teacherLink)teacherLink.hidden=data.cloud_role==='student';
 if(state.license?.required&&!state.license?.active){licenseGate(state.license);return false;}
 if(data.teacher_security?.required&&data.teacher_security.configured===false){teacherSetupGate();return false;}
 document.body.classList.remove('license-locked');
 $('#profile-select').closest('label')?.classList.remove('hidden');
 if(!state.profiles.length)throw new Error('ALLEN no encontró perfiles locales.');
 if(!state.profiles.some(p=>p.id===state.profile))state.profile=state.profiles[0].id;
 updateProfiles();applyAppearance();return true;
}
setInterval(()=>{if(!document.hidden&&Date.now()-lastActivity<60000&&!['Inicio','Configuración','Privacidad','Progreso','Docente'].includes(state.page)){api('/study','POST',{profile_id:state.profile,subject:state.page==='Tutor'?($('#chat-subject')?.value||'Tutor'):state.page,seconds:30}).catch(()=>{});}},30000);
if(cloudRuntimeRequired&&!cloudSync.signedIn)cloudLoginGate();else await guarded(async()=>{const ready=await bootstrap();if(!ready)return;state.page=decodeURIComponent(location.hash.slice(1))||'Inicio';await render();state.model=await api('/model/status');document.querySelectorAll('.ai-state').forEach(el=>{el.textContent=state.model.connected?'IA LOCAL ACTIVA':'IA local sin conectar';el.classList.toggle('green',state.model.connected);});if(state.model.connected)document.querySelector('.model-notice')?.remove();if($('#model-health'))$('#model-health').textContent=state.model.state;document.querySelectorAll('.model-description').forEach(el=>el.textContent=state.model.connected?'Tu modelo local está listo.':'Las respuestas libres necesitan conectar un modelo local.');});

/* --- Aprender: página reconstruida desde allen-aprender.html --- */
const APPRENDER_HTML="<svg class=\"sprite\" width=\"0\" height=\"0\"><defs><path id=\"sp\" fill=\"currentColor\" d=\"M12 1c1 6 5 10 11 11-6 1-10 5-11 11-1-6-5-10-11-11 6-1 10-5 11-11z\"/><path id=\"ht\" fill=\"currentColor\" d=\"M12 21C4 14 2 10 2 7a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 3-2 7-10 14z\"/><circle id=\"rg\" r=\"8\" cx=\"12\" cy=\"12\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3.5\"/><path id=\"st\" fill=\"currentColor\" d=\"M12 2l2.9 6.6 7.1.7-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.3l7.1-.7z\"/></defs></svg>\n<div class=\"aprender\">\n<div class=\"deco\" aria-hidden=\"true\"><svg class=\"apd1 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd2 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd3 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd4 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd5 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd6 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><span class=\"apd7 dc dot\"></span><span class=\"apd8 dc dot\"></span><span class=\"apd9 dc dot\"></span><span class=\"apd10 dc dot\"></span><span class=\"apd11 dc dot\"></span><svg class=\"apd12 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd13 dc\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd14 dc\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"apd15 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd16 dc\" viewBox=\"0 0 24 24\"><use href=\"#rg\"/></svg><svg class=\"apd17 dc\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd18 dc\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd19 dc\" viewBox=\"0 0 24 24\"><use href=\"#rg\"/></svg><svg class=\"apd20 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd21 dc\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"apd22 dc\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd23 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd24 dc\" viewBox=\"0 0 24 24\"><use href=\"#rg\"/></svg><svg class=\"apd25 dc\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd26 dc\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"apd27 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd28 dc\" viewBox=\"0 0 24 24\"><use href=\"#rg\"/></svg><svg class=\"apd29 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd30 dc\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"apd31 dc\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd32 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd33 dc\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd34 dc\" viewBox=\"0 0 24 24\"><use href=\"#rg\"/></svg><svg class=\"apd35 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd36 fall\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd37 fall\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd38 fall\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"apd39 fall\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd40 fall\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd41 fall\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"apd42 fall\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd43 fall\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd44 fall\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"apd45 fall\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><span class=\"apd46 comet\"></span><span class=\"apd47 comet\"></span><span class=\"apd48 comet\"></span><svg class=\"wave\" viewBox=\"0 0 1440 120\" preserveAspectRatio=\"none\"><path fill=\"#FFE9CF\" d=\"M0 60c180-50 360-50 540 0s360 50 540 0 270-30 360-10v70H0z\"/><path fill=\"#FFDDB5\" d=\"M0 90c200-40 420-40 640 0s480 30 800-10v40H0z\"/></svg>\n\n</div>\n<div class=\"wrap\">\n<section class=\"hero\"><i class=\"aph1 hs pl\"></i><i class=\"aph2 hs pp\"></i><svg class=\"aph3 hd\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"aph4 hd\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"aph5 hd\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"aph6 hd\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg>\n<div class=\"txt\"><h1>Sigue tu curiosidad</h1><span class=\"pill\">Elige una materia y empezamos</span>\n<form class=\"ask\" id=\"aprender-buscar\"><input id=\"aprender-input\" aria-label=\"Buscar una materia\" placeholder=\"Buscar una materia…\" maxlength=\"60\"><button type=\"button\" class=\"go2\" id=\"aprender-buscar-btn\">Buscar</button></form></div>\n<div class=\"mas\"><span class=\"mas-silueta\" aria-hidden=\"true\"></span><img src=\"/static/assets/aprender/allen-libro.webp\" alt=\"Allen con un lápiz\"></div></section></div>\n\n<section class=\"steps\" aria-label=\"Cómo aprendemos\">\n<div><b>1</b>Te explico la idea</div><i></i><div><b>2</b>Vemos un ejemplo</div><i></i><div><b>3</b>Tú respondes una pregunta</div></section>\n\n<section class=\"sec\"><h2>Herramientas de Allen</h2><div class=\"tools\"><button class=\"tl\" data-tool=\"Método Allen\"><span class=\"te\">✨</span><span><b>Cómo estudiar con Allen</b><br>Recuerda, explica y repasa</span></button><button class=\"tl\" data-tool=\"Explicar\"><span class=\"te\">💡</span><span><b>Explicaciones sencillas</b><br>Mira una idea de otra forma</span></button><button class=\"tl\" data-tool=\"Resumir\"><span class=\"te\">📚</span><span><b>Organiza tus apuntes</b><br>Convierte tus textos en una guía</span></button></div></section>\n\n<section class=\"sec\"><h2>Materias</h2>\n<div class=\"chips\" role=\"group\" aria-label=\"Filtrar\"><button class=\"chip\" aria-pressed=\"true\" data-f=\"todas\">Todas</button><button class=\"chip\" aria-pressed=\"false\" data-f=\"escuela\">Escuela</button><button class=\"chip\" aria-pressed=\"false\" data-f=\"tecnologia\">Tecnología</button><button class=\"chip\" aria-pressed=\"false\" data-f=\"estudiar\">Estudiar mejor</button></div>\n<div class=\"grid\" id=\"grid\"><div class=\"cd\" data-cat=\"escuela\" data-n=\"matemáticas\"><button type=\"button\" data-subject=\"matemáticas\"><span class=\"ic\">🔢</span><h3>Matemáticas</h3><p>Números, formas y retos</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"escuela\" data-n=\"ciencias\"><button type=\"button\" data-subject=\"ciencias\"><span class=\"ic\">🔬</span><h3>Ciencias</h3><p>Descubre cómo funciona el mundo</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"escuela\" data-n=\"inglés\"><button type=\"button\" data-subject=\"inglés\"><span class=\"ic\">🔤</span><h3>Inglés</h3><p>Palabras nuevas, paso a paso</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"escuela\" data-n=\"español\"><button type=\"button\" data-subject=\"español\"><span class=\"ic\">📖</span><h3>Español</h3><p>Lee, escribe y cuenta historias</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"escuela\" data-n=\"historia\"><button type=\"button\" data-subject=\"historia\"><span class=\"ic\">🏛️</span><h3>Historia</h3><p>Viaja al pasado</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"escuela\" data-n=\"geografía\"><button type=\"button\" data-subject=\"geografía\"><span class=\"ic\">🧭</span><h3>Geografía</h3><p>Países, mapas y paisajes</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"tecnologia\" data-n=\"programación\"><button type=\"button\" data-subject=\"programación\"><span class=\"ic\">💻</span><h3>Programación</h3><p>Crea tus primeros programas</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"tecnologia\" data-n=\"tecnología\"><button type=\"button\" data-subject=\"tecnología\"><span class=\"ic\">🔧</span><h3>Tecnología</h3><p>Cómo funcionan las cosas</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"tecnologia\" data-n=\"redes\"><button type=\"button\" data-subject=\"redes\"><span class=\"ic\">🌐</span><h3>Redes</h3><p>Cómo viaja Internet</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"tecnologia\" data-n=\"ciberseguridad\"><button type=\"button\" data-subject=\"ciberseguridad\"><span class=\"ic\">🛡️</span><h3>Ciberseguridad</h3><p>Protégete en línea</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"tecnologia\" data-n=\"ia\"><button type=\"button\" data-subject=\"ia\"><span class=\"ic\">🤖</span><h3>IA</h3><p>Conoce a las máquinas que piensan</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"estudiar\" data-n=\"estudio\"><button type=\"button\" data-subject=\"estudio\"><span class=\"ic\">📝</span><h3>Estudio</h3><p>Trucos para recordar más</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"estudiar\" data-n=\"pensamiento crítico\"><button type=\"button\" data-subject=\"pensamiento crítico\"><span class=\"ic\">🧩</span><h3>Pensamiento crítico</h3><p>Aprende a hacer buenas preguntas</p><span class=\"go\">¡Vamos!</span></button></div></div><p id=\"vacio\" hidden>No encontré esa materia. ¡Prueba con otra palabra!</p></section>\n\n\n</div>\n</div>";
function aprenderPage(){return APPRENDER_HTML;}
function bindAprender(){
 const root=content.querySelector('.aprender');if(!root)return;
 const cards=[...root.querySelectorAll('.cd')];let filtro='todas';
 const input=root.querySelector('#aprender-input');
 const ver=()=>{
  const q=(input&&input.value?input.value:'').trim().toLowerCase();let n=0;
  cards.forEach(c=>{const ok=(filtro==='todas'||c.dataset.cat===filtro)&&c.dataset.n.includes(q);c.hidden=!ok;n+=ok;});
  const vacio=root.querySelector('#vacio');if(vacio)vacio.hidden=n>0;
 };
 if(input)input.oninput=ver;
 root.querySelectorAll('.chip').forEach(b=>b.onclick=()=>{filtro=b.dataset.f;root.querySelectorAll('.chip').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));ver();});
 root.querySelectorAll('.cd button[data-subject]').forEach(b=>b.onclick=()=>{
  selectedSubject=b.dataset.subject;
  try{localStorage.setItem('allen-learn-subject',b.dataset.subject);}catch(e){}
  go('Tutor');
 });
 root.querySelectorAll('.tl[data-tool]').forEach(b=>b.onclick=()=>go(b.dataset.tool));
 const form=root.querySelector('#aprender-buscar');
 if(form)form.onsubmit=e=>{
  e.preventDefault();
  const q=(input&&input.value?input.value:'').trim().toLowerCase();
  if(!q){if(input)input.focus();return;}
  const hit=cards.find(c=>!c.hidden&&c.dataset.n.includes(q));
  if(hit){const btn=hit.querySelector('button');if(btn)btn.click();}
  else toast('No encontré esa materia. ¡Prueba con otra!');
 };
}

/* --- Practicar: reconstruido desde "iAllen practicar.html" --- */
const PRACTICAR_HTML="<div class=\"practicar\"><div class=\"pr1\">\n<svg class=\"pr2\" aria-hidden=\"true\" viewBox=\"0 0 124 52\"><path d=\"M20 50 C0 50 0 22 24 22 C26 0 62 -4 70 18 C90 6 112 22 102 36 C124 36 122 50 104 50 Z\" fill=\"#FFFFFF\"></path></svg>\n<svg class=\"pr3\" aria-hidden=\"true\" viewBox=\"0 0 124 52\"><path d=\"M20 50 C0 50 0 22 24 22 C26 0 62 -4 70 18 C90 6 112 22 102 36 C124 36 122 50 104 50 Z\" fill=\"#FFFFFF\"></path></svg>\n<svg class=\"pr4\" aria-hidden=\"true\" viewBox=\"0 0 124 52\"><path d=\"M20 50 C0 50 0 22 24 22 C26 0 62 -4 70 18 C90 6 112 22 102 36 C124 36 122 50 104 50 Z\" fill=\"#FFFFFF\"></path></svg>\n<svg class=\"pr5\" aria-hidden=\"true\" viewBox=\"0 0 124 52\"><path d=\"M20 50 C0 50 0 22 24 22 C26 0 62 -4 70 18 C90 6 112 22 102 36 C124 36 122 50 104 50 Z\" fill=\"#FFFFFF\"></path></svg>\n<svg class=\"pr6\" aria-hidden=\"true\" viewBox=\"-12 -12 24 24\"><path d=\"M0 -11l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z\" fill=\"#FFC233\"></path></svg>\n<svg class=\"pr7\" aria-hidden=\"true\" viewBox=\"-12 -12 24 24\"><path d=\"M0 -11l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z\" fill=\"#FFC233\"></path></svg>\n<svg class=\"pr8\" aria-hidden=\"true\" viewBox=\"-12 -12 24 24\"><path d=\"M0 -11l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z\" fill=\"#FFC233\"></path></svg>\n<svg class=\"pr9\" aria-hidden=\"true\" viewBox=\"-12 -12 24 24\"><path d=\"M0 -11l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z\" fill=\"#FFC233\"></path></svg>\n<svg class=\"pr10\" aria-hidden=\"true\" viewBox=\"0 0 1200 200\" preserveAspectRatio=\"none\"><path d=\"M0 80 Q250 -20 520 90 T1200 60 V200 H0Z\" fill=\"#A8E0B4\"></path><path d=\"M0 150 Q350 60 700 140 T1200 120 V200 H0Z\" fill=\"#FFE3BC\"></path></svg>\n<img class=\"pr11\" src=\"/static/assets/practicar/mono-fondo.webp\" alt=\"\" aria-hidden=\"true\">\n<img class=\"pr12\" src=\"/static/assets/practicar/mono-fondo.webp\" alt=\"\" aria-hidden=\"true\">\n<img class=\"pr13\" src=\"/static/assets/practicar/mono-fondo.webp\" alt=\"\" aria-hidden=\"true\">\n<img class=\"pr14\" src=\"/static/assets/practicar/mono-fondo.webp\" alt=\"\" aria-hidden=\"true\">\n\n\n<main class=\"pr22\" id=\"practicar\">\n<section class=\"hero\" aria-label=\"Cada intento te hace crecer\">\n<svg viewBox=\"0 0 980 420\" aria-hidden=\"true\"><defs><clipPath id=\"s\"><polygon points=\"36,418 10,392 10,212 46,190 300,190 340,152 600,152 640,114 934,114 970,148 970,392 944,418\"/></clipPath></defs>\n<polygon points=\"36,418 10,392 10,212 46,190 300,190 340,152 600,152 640,114 934,114 970,148 970,392 944,418\" fill=\"#FF7A1A\"/>\n<g clip-path=\"url(#s)\"><image href=\"/static/assets/practicar/hero-monkey-1.webp\" x=\"395\" y=\"262\" width=\"120\" height=\"120\" opacity=\".16\" transform=\"rotate(-10 455 322)\"/><image href=\"/static/assets/practicar/hero-monkey-2.webp\" x=\"560\" y=\"170\" width=\"110\" height=\"110\" opacity=\".16\" transform=\"rotate(12 615 225)\"/>\n<path class=\"tw d0\" d=\"M0,-9 L2.7,-2.8 9,-2.8 4,1.6 5.8,8 0,4.3 -5.8,8 -4,1.6 -9,-2.8 -2.7,-2.8z\" fill=\"#FFD23F\" transform=\"translate(330 225) scale(1.2)\"/><path class=\"tw d1\" d=\"M0,-9 L2.7,-2.8 9,-2.8 4,1.6 5.8,8 0,4.3 -5.8,8 -4,1.6 -9,-2.8 -2.7,-2.8z\" fill=\"#fff\" transform=\"translate(560 200) scale(0.9)\"/><path class=\"tw d2\" d=\"M0,-9 L2.7,-2.8 9,-2.8 4,1.6 5.8,8 0,4.3 -5.8,8 -4,1.6 -9,-2.8 -2.7,-2.8z\" fill=\"#FFD23F\" transform=\"translate(930 160) scale(1)\"/><path class=\"tw d1_5\" d=\"M0,-9 L2.7,-2.8 9,-2.8 4,1.6 5.8,8 0,4.3 -5.8,8 -4,1.6 -9,-2.8 -2.7,-2.8z\" fill=\"#FFE0BD\" transform=\"translate(30 250) scale(0.8)\"/></g>\n<g transform=\"translate(205 190) scale(0.9)\"><g class=\"sw d0\"><path d=\"M0,0 C0,-12 0,-20 0,-30\" stroke=\"#2F9685\" stroke-width=\"4\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M0,-26 C-20,-36 -30,-22 -30,-16 C-14,-12 -4,-16 0,-26Z\" fill=\"#6FD3C1\"/><path d=\"M0,-30 C20,-42 32,-28 32,-22 C16,-18 4,-22 0,-30Z\" fill=\"#4FC9B4\"/></g></g><g transform=\"translate(480 152) scale(1.2)\"><g class=\"sw d0_7\"><path d=\"M0,0 C0,-12 0,-20 0,-30\" stroke=\"#2F9685\" stroke-width=\"4\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M0,-26 C-20,-36 -30,-22 -30,-16 C-14,-12 -4,-16 0,-26Z\" fill=\"#6FD3C1\"/><path d=\"M0,-30 C20,-42 32,-28 32,-22 C16,-18 4,-22 0,-30Z\" fill=\"#4FC9B4\"/></g></g><g transform=\"translate(668 114) scale(1.5)\"><g class=\"sw d1_4\"><path d=\"M0,0 C0,-12 0,-20 0,-30\" stroke=\"#2F9685\" stroke-width=\"4\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M0,-26 C-20,-36 -30,-22 -30,-16 C-14,-12 -4,-16 0,-26Z\" fill=\"#6FD3C1\"/><path d=\"M0,-30 C20,-42 32,-28 32,-22 C16,-18 4,-22 0,-30Z\" fill=\"#4FC9B4\"/></g></g>\n<path class=\"tw d0_5\" d=\"M0,-9 L2.7,-2.8 9,-2.8 4,1.6 5.8,8 0,4.3 -5.8,8 -4,1.6 -9,-2.8 -2.7,-2.8z\" fill=\"#FFD23F\" transform=\"translate(120 70) scale(1.3)\"/><path class=\"tw d1_2\" d=\"M0,-9 L2.7,-2.8 9,-2.8 4,1.6 5.8,8 0,4.3 -5.8,8 -4,1.6 -9,-2.8 -2.7,-2.8z\" fill=\"#fff\" transform=\"translate(470 64) scale(1)\"/><path class=\"tw d0_2\" d=\"M0,-9 L2.7,-2.8 9,-2.8 4,1.6 5.8,8 0,4.3 -5.8,8 -4,1.6 -9,-2.8 -2.7,-2.8z\" fill=\"#FFD23F\" transform=\"translate(820 22) scale(1.1)\"/><path class=\"tw d2\" d=\"M0,-9 L2.7,-2.8 9,-2.8 4,1.6 5.8,8 0,4.3 -5.8,8 -4,1.6 -9,-2.8 -2.7,-2.8z\" fill=\"#fff\" transform=\"translate(940 60) scale(0.8)\"/>\n</svg>\n<div class=\"txt\"><h1>Cada intento<br>te hace <mark>crecer</mark></h1><span class=\"pill\">¿Cómo quieres practicar hoy?</span></div>\n<img class=\"allen\" src=\"/static/assets/practicar/allen-hero.webp\" alt=\"Allen con un lápiz, pensando\">\n</section>\n\n<section class=\"pr29\" aria-label=\"Formas de practicar\">\n<a href=\"#Aventura\" class=\"pr30 c-ancha flota\">\n<span class=\"pr-c\"><span class=\"pr-c__img\"><img class=\"pr32\" src=\"/static/assets/practicar/aventura.webp\" alt=\"Aventura: Allen con un trofeo\"></span><span class=\"pr-c__tx\"><h2 class=\"pr-h\">Aventura</h2><span class=\"pr-tx\">Resuelve una misión paso a paso.</span><span class=\"pr35\">Empezar ›</span></span></span></a>\n<a href=\"#Quiz\" class=\"pr36 c-ancha2 flota\">\n<span class=\"pr-c\"><span class=\"pr-c__img\"><img class=\"pr37\" src=\"/static/assets/practicar/quiz.webp\" alt=\"Quiz: Allen pensando\"></span><span class=\"pr-c__tx\"><h2 class=\"pr-h\">Quiz</h2><span class=\"pr-tx\">De 1 a 10 preguntas con explicación.</span><span class=\"pr35\">Empezar ›</span></span></span></a>\n<a href=\"#Tarjetas\" class=\"pr38 c-alta t1 flota\">\n<span class=\"pr-c\"><span class=\"pr-c__img\"><img class=\"pr40\" src=\"/static/assets/practicar/flashcards.webp\" alt=\"Flashcards: Allen con una tarjeta\"></span><span class=\"pr-c__tx\"><h2 class=\"pr-h\">Flashcards</h2><span class=\"pr-tx\">Tarjetas con tus apuntes.</span><span class=\"pr42\">Empezar ›</span></span></span></a>\n<a href=\"#Matemáticas\" class=\"pr43 c-alta t2 flota\">\n<span class=\"pr-c\"><span class=\"pr-c__img\"><img class=\"pr40\" src=\"/static/assets/practicar/ejercicios.webp\" alt=\"Ejercicios: Allen con una hoja\"></span><span class=\"pr-c__tx\"><h2 class=\"pr-h\">Ejercicios</h2><span class=\"pr-tx\">Un problema a la vez, sin prisas.</span><span class=\"pr35\">Empezar ›</span></span></span></a>\n<a href=\"#Tutor\" class=\"pr44 c-alta t3 flota\">\n<span class=\"pr-c\"><span class=\"pr-c__img\"><img class=\"pr46\" src=\"/static/assets/practicar/tutor.webp\" alt=\"Tutor: Allen con un portátil\"></span><span class=\"pr-c__tx\"><h2 class=\"pr-h\">Tutor</h2><span class=\"pr-tx\">Pide una pista y descubre el siguiente paso.</span><span class=\"pr35\">Empezar ›</span></span></span></a>\n</section>\n<div class=\"pr47\">Hecho para mentes curiosas. Aprende a tu ritmo, estés donde estés.</div>\n</main>\n</div>\n</div>";
function practicarPage(){return PRACTICAR_HTML;}
function bindPracticar(){content.querySelectorAll('.practicar a').forEach(a=>{a.onclick=e=>{e.preventDefault();go(decodeURIComponent(a.getAttribute('href').slice(1)));};});}
