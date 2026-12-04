import {actions,actionBar,welcome,memoryForm,savedPage,studyControls,bindStudy,resetStudy} from './components/learning.js';
import {icon,AllenMascot,AllenLoader,FeatureCard,EmptyState} from './components/ui.js';
import {api,setToken,streamChat} from './services.js';
import {escapeHTML as esc,markdown} from './components/markdown.js';
import {adventurePage,bindAdventure,chatV2Bar,chatActionText,achievementPanel,libraryVisual,studyMethodPage} from './components/v2.js';
import {planAllenPage,bindPlanAllen} from './components/study-session.js';
import {adventureContinuityPage,bindAdventureContinuity} from './components/adventure-session.js';
import {teacherStudioPage,bindTeacherStudio,coursesPage,bindCourses} from './components/course-studio.js';
import {allenGuide} from './components/allen-guide.js';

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
// A device without a student name starts on the welcome screen first.
// Every launch starts on the welcome screen that asks for the student's name.
try{
 if(sessionStorage.getItem('allen-just-named')){sessionStorage.removeItem('allen-just-named');}
 else if(location.pathname!=='/welcome'){location.replace('/welcome');}
}catch{}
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
function network(){ $('#network').innerHTML=icon('shield-check',16)+' Privado y offline';$('#network').title='Allen procesa las conversaciones dentro de este dispositivo.'; }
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
  const pages={Guardado:()=>api('/saved?profile_id='+state.profile).then(savedPage),Inicio:homeSimple,Aprender:aprenderPage,Cursos:coursesPage,'Teacher Studio':teacherStudioPage,'Método Allen':()=>studyMethodPage(),'Plan Allen':()=>planAllenPage(profile().level),Practicar:practicarPage,Aventura:()=>adventureContinuityPage(api,state.profile),Perfil:profilePage,Quiz:quizPage,Matemáticas:quizPage,Biblioteca:libraryPage,Tarjetas:cardsPage,Progreso:progressPage,Docente:progressPage,Configuración:settingsPage,Privacidad:privacyPage};
  const html=await (pages[state.page]||chatPage)();if(epoch!==pageEpoch)return;
  content.innerHTML=html;content.setAttribute('aria-busy','false');applyDynamicStyles(content);
  document.body.classList.toggle('page-practicar',state.page==='Practicar');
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
// Inicio: héroe hexagonal, libreta del día y cuatro actividades (según el HTML).
async function homeSimple(){
 const name=profile().name||'';
 let goal='';let stars=0;
 try{goal=localStorage.getItem('allen-goal-'+state.profile)||'';}catch{}
 try{stars=Number(localStorage.getItem('allen-stars-'+state.profile))||0;}catch{}
 let steps=[];try{steps=JSON.parse(localStorage.getItem('allen-steps-'+state.profile)||'[]')||[];}catch{}
 return `<div class="allen-home home-shell">
 <section class="ah-hero">
  <div class="ah-txt">
   <h1>¡Hola, ${esc(name)}!</h1>
   <span class="ah-pill">¿Jugamos a aprender?</span>
   <form class="ah-ask" id="home-question"><label class="sr-only" for="home-input">Pregúntale algo a Allen</label><input id="home-input" maxlength="12000" placeholder="Pregúntale algo a Allen…"><button type="submit">¡Vamos!</button></form>
  </div>
  <div class="ah-mascot" id="ah-mascot"><span class="ah-say" id="ah-say"></span><img src="/static/assets/home/allen-hero-nobg.png" alt="Allen saludando"></div>
 </section>
 <div class="ah-mid">
  <section class="ah-note" aria-label="Mi libreta de hoy">
   <div class="ah-rings" aria-hidden="true"></div>
   <div class="ah-paper">
    <h2>Mi libreta de hoy</h2>
    <label class="ah-row" for="ah-goal-input"><span>Hoy quiero lograr:</span><input id="ah-goal-input" maxlength="120" value="${esc(goal)}" placeholder="repasar matemáticas"></label>
    <p class="ah-sub">Mis 5 pasos. ¡Toca la estrella cuando lo logres!</p>
    ${[1,2,3,4,5].map(i=>`<div class="ah-row ah-step"><button type="button" class="ah-star${i<=stars?' on':''}" data-star="${i}" aria-label="Paso ${i}" aria-pressed="${i<=stars}">★</button><input maxlength="120" data-step="${i}" aria-label="Paso ${i}" placeholder="Mi paso ${i}" value="${esc(steps[i-1]||'')}"></div>`).join('')}
    <button type="button" class="ah-save" id="ah-goal-save">Guardar mi meta</button>
   </div>
   <img class="ah-peek" src="/static/assets/home/allen-sit-nobg.png" alt="">
  </section>
  <section class="ah-acts" aria-label="Elige una actividad">
   <a class="ah-act i1" href="#Aprender"><span class="ah-i1"><img src="/static/assets/home/act-aprender-nobg.png" alt=""></span><b>Aprender</b></a>
   <a class="ah-act i2" href="#Practicar"><span class="ah-i2"><img src="/static/assets/home/act-practicar-nobg.png" alt=""></span><b>Quiz</b></a>
   <a class="ah-act i3" href="#Tarjetas"><span class="ah-i3"><img src="/static/assets/home/act-tarjetas-nobg.png" alt=""></span><b>Tarjetas</b></a>
   <a class="ah-act i4" href="#Biblioteca"><span class="ah-i4"><img src="/static/assets/home/act-biblioteca-nobg.png" alt=""></span><b>Biblioteca</b></a>
  </section>
 </div>
 </div>`;
}

function bindHomeSimple(){
 const mascot=$('#ah-mascot'),say=$('#ah-say');
 const hablar=t=>{if(!say)return;say.textContent=t;if(!mascot)return;mascot.classList.remove('ah-bounce');void mascot.offsetWidth;mascot.classList.add('ah-bounce');};
 if(mascot&&say){
  const frases=['¡Hola! Soy Allen 🐵','¡Qué bueno verte!','¿Aprendemos algo?','¡Tú puedes!'];let k=0;
  mascot.querySelector('img').onclick=()=>hablar(frases[k++%frases.length]);
 }
 const ask=$('#home-question');
 if(ask)ask.onsubmit=e=>{
  e.preventDefault();
  const value=$('#home-input').value.trim();
  if(!value){hablar('¡Escríbeme algo!');return;}
  const exam=detectExamIntent(value);
  if(exam){try{sessionStorage.setItem('allen-plan-prefill',JSON.stringify(exam));}catch{}hablar('¡Vamos a organizar ese examen!');go('Plan Allen');return;}
  hablar('¡Buena pregunta! Pensemos juntos…');
  pendingPrompt=value;go('Preguntar');
 };
 const goal=$('#ah-goal-input');
 const save=$('#ah-goal-save');
 const steps=[...content.querySelectorAll('[data-step]')];
 if(save)save.onclick=()=>{
  try{
   localStorage.setItem('allen-goal-'+state.profile,goal.value.trim());
   localStorage.setItem('allen-steps-'+state.profile,JSON.stringify(steps.map(i=>i.value.trim())));
  }catch{}
  hablar(goal.value.trim()?'¡Meta guardada! Vamos por ella 💪':'¿Qué quieres lograr hoy?');
 };
 content.querySelectorAll('.ah-star').forEach(button=>button.onclick=()=>{
  const value=Number(button.dataset.star);
  let current=0;try{current=Number(localStorage.getItem('allen-stars-'+state.profile))||0;}catch{}
  current=value<=current?value-1:value;
  try{localStorage.setItem('allen-stars-'+state.profile,String(current));}catch{}
  content.querySelectorAll('.ah-star').forEach(other=>{
   const on=Number(other.dataset.star)<=current;
   other.classList.toggle('on',on);other.setAttribute('aria-pressed',String(on));
  });
  hablar(current===5?'¡Lo lograste todo! 🎉':current?`¡Muy bien! ${current} de 5`:'¡Sigamos!');
 });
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

async function progressPage(){
 const [p,results,continuityData]=await Promise.all([api('/progress?profile_id='+state.profile),api('/quiz/results?profile_id='+state.profile),api('/continuity?profile_id='+state.profile)]);
 const mastery=continuityData?.mastery||[],strong=mastery.filter(x=>Number(x.mastery_score)>=80).length,developing=mastery.filter(x=>Number(x.mastery_score)>=55&&Number(x.mastery_score)<80).length,weak=mastery.filter(x=>Number(x.mastery_score)<55).length;
 const totalSeconds=(p.subjects||[]).reduce((a,x)=>a+(x.seconds||0),0)||1;
 const subjectBars=(p.subjects||[]).filter(s=>(s.seconds||0)>0).map(s=>`<article class="v4-subject-row"><div class="row spaced"><b>${esc(s.subject)}</b><span>${(s.seconds||0)<60?'&lt;1 min':Math.round((s.seconds||0)/60)+' min'}</span></div><div><i data-width-pct="${Math.max(5,Math.round((s.seconds||0)/totalSeconds*100))}"></i></div></article>`).join('');
 const recent=results.slice(0,5).map(r=>`<article class="v4-recent-result"><span>${esc(r.config.subject+' · '+r.config.topic)}</span><b>${r.result.score}/${r.result.total}</b></article>`).join('');
 return heading(state.page==='Docente'?'Acompañar su aprendizaje':'Tu progreso','Entiende qué avanzó, qué necesita práctica y cuál es el siguiente paso.')+`
 <section class="v4-progress-hero"><div><span class="eyebrow">PANORAMA DE APRENDIZAJE</span><h2>${p.xp?'Estás construyendo constancia.':'Tu progreso empieza con la primera práctica.'}</h2><p>Sin rankings. Solo evidencia de tu propio aprendizaje.</p></div>${AllenMascot(p.xp?'celebrating':'studying')}</section>
 <section class="v4-kpi-grid"><article><span>Tiempo activo</span><b>${p.minutes} min</b><small>registrados localmente</small></article><article><span>Temas dominados</span><b>${strong}</b><small>${developing} en desarrollo</small></article><article><span>Por reforzar</span><b>${weak}</b><small>${continuityData?.due_topic_reviews?.length||0} repasos pendientes</small></article><article><span>Constancia</span><b>${p.streak} ${p.streak===1?'día':'días'}</b><small>${p.xp} XP acumulados</small></article></section>
 <div class="v4-progress-grid"><section class="panel"><div class="row spaced"><div><span class="eyebrow">MATERIAS</span><h2>Dónde estás invirtiendo tiempo</h2></div></div><div class="v4-subject-list">${subjectBars||'<p class="muted">Tus materias aparecerán aquí cuando estudies.</p>'}</div></section>
 <section class="panel"><span class="eyebrow">MASTERY</span><h2>Estado de tus temas</h2><div class="v4-mastery-donut" data-mastery-strong="${strong}" data-mastery-developing="${developing}" data-mastery-weak="${weak}" data-mastery-total="${Math.max(1,strong+developing+weak)}"><div><b>${strong+developing+weak}</b><span>temas</span></div></div><div class="v4-legend"><span><i class="strong"></i>Dominados ${strong}</span><span><i class="developing"></i>En desarrollo ${developing}</span><span><i class="weak"></i>Reforzar ${weak}</span></div></section></div>
 <section class="panel v4-recent"><div class="row spaced"><div><span class="eyebrow">ACTIVIDAD RECIENTE</span><h2>Últimos quizzes</h2></div><button data-page="Quiz">Practicar</button></div><div>${recent||'<p class="muted">Aún no has terminado un quiz.</p>'}</div></section>
 ${achievementPanel(p,results)}`;
}
function bindProgress(){}

async function settingsPage(){const health=await api('/health'),license=await api('/license/status'),s=state.settings,p=profile();return heading('A tu manera','Tu perfil, tu espacio y el cerebro local de Allen.')+`
 <section class="panel license-settings"><div class="row spaced"><div><span class="eyebrow">LICENCIA OFFLINE</span><h2>Licencia y suscripción</h2></div><span class="pill ${license.active?'green':''}">${license.active?'ACTIVA':'REQUIERE RENOVACIÓN'}</span></div>
 <div class="license-summary"><div><span>Cliente</span><b>${esc(license.customer||'—')}</b></div><div><span>Plan</span><b>${esc(license.plan||'—')}</b></div><div><span>Licencia</span><b>${esc(license.license_id||'—')}</b></div><div><span>Válida hasta</span><b>${esc(licenseDate(license.valid_until))}</b></div><div><span>Días restantes</span><b>${license.days_remaining??'—'}</b></div><div><span>Perfiles</span><b>Sin límite</b></div></div>
 <div class="license-machine compact"><span>MACHINE ID</span><code>${esc(license.machine_id||'—')}</code></div>
 <div class="row"><label class="button-like">Importar renovación<input id="license-renew-file" type="file" accept=".license,application/json" hidden></label></div>
 <p id="license-renew-feedback" class="muted">Renovar no requiere reinstalar ALLEN y no elimina ningún dato.</p></section>
 <div class="panel"><h2>Tu perfil local</h2><form id="profile-form" class="stack"><div class="field-grid"><label>Nombre o apodo<input id="profile-name" maxlength="40" value="${esc(p.name)}" required></label>${field('Nivel educativo','profile-level',levels,p.level)}<label>Edad (opcional)<input type="number" id="profile-age" min="5" max="120" value="${p.age??''}"></label>${field('Avatar','profile-avatar',['🐵','🦊','🐼','🐸','🦉'],p.avatar)}</div><div class="row"><button class="primary">Guardar perfil</button><button type="button" id="add-profile">Crear otro perfil con estos datos</button></div></form></div>
 <div class="panel"><h2>Preferencias del dispositivo</h2><p class="muted">Conecta el cerebro de Allen en este dispositivo. No hace falta una cuenta ni una API de pago.</p><form id="settings-form" class="stack"><details class="advanced"><summary>Avanzado · modelo local</summary><div class="field-grid"><label>Dirección local<input id="ai-server" value="${esc(s.ai_server)}" required></label><label>Modelo (vacío = detectar automáticamente)<input id="model" value="${esc(s.model)}" maxlength="200" list="models"><datalist id="models">${options(state.model?.models||[])}</datalist></label><label>Creatividad · 0 a 1.5<input id="temperature" type="number" min="0" max="1.5" step="0.1" value="${s.temperature}" required></label><label>Contexto · 2048 a 32768<input id="context" type="number" min="2048" max="32768" value="${s.context_size}" required></label><label>Respuesta máxima · 64 a 4096 tokens<input id="max-tokens" type="number" min="64" max="4096" value="${s.max_tokens}" required></label></div><p class="muted">El contexto también debe configurarse al iniciar llama.cpp con -c. Elegir un nombre aquí no descarga ni carga otro modelo.</p><label class="check"><input id="demo" type="checkbox" ${s.demo?'checked':''}>Usar siempre modo demo</label></details><div class="field-grid">${field('Rendimiento de la IA','performance',['Rápido','Equilibrado','Detallado'],s.performance||'Equilibrado')}<label>Conservar conversaciones (días)<input id="retention" type="number" min="1" max="90" value="${s.retention_days}" required></label></div><div class="row"><label class="check"><input id="save-history" type="checkbox" ${s.save_history?'checked':''}>Guardar historial</label></div><h2>Accesibilidad</h2><div class="field-grid">${field('Tamaño del texto','font-size',['normal','grande','muy grande'],s.font_size)}<label class="check"><input id="contrast" type="checkbox" ${s.high_contrast?'checked':''}>Alto contraste</label></div><div><button class="primary">Guardar configuración</button></div></form></div>
 <section class="panel"><div class="row spaced"><h2>Todo en su lugar</h2><button id="refresh-status">Comprobar conexión</button></div><p>✓ Aplicación funcionando &nbsp; ✓ Base de datos disponible</p><p>✓ Biblioteca: ${health.library} lecturas locales</p><p id="model-health">${esc(state.model?.state||'Comprobando…')}</p>${state.model?.metrics?.time_to_first_token!=null?`<p class="muted">Rendimiento local · primera respuesta: ${state.model.metrics.time_to_first_token}s · generación: ~${state.model.metrics.estimated_tokens_per_second??'—'} tok/s estimados · modo ${esc(state.model.metrics.mode||'Equilibrado')}</p>`:''}<p class="muted">${navigator.onLine?'Red disponible según el navegador; acceso a Internet no comprobado.':'Sin conexión de red según el navegador.'} No hacemos peticiones externas para comprobarlo.</p><p class="muted">Estas preferencias se comparten en este dispositivo.</p></section>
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
 <section class="panel"><div class="row spaced"><div><span class="eyebrow">TU CAMINO</span><h2>Aprendizaje personal, sin rankings.</h2></div><button data-page="Progreso">Ver progreso completo</button></div><p>Nivel actual: <b>${esc(progress.level)}</b></p>${stats(progress)}<p class="muted">Tus perfiles viven en este dispositivo y no requieren correo, teléfono ni cuenta en la nube.</p></section>`;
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
 async function refreshRecovery(){const report=await api('/system/integrity');const box=$('#db-health'),select=$('#recovery-snapshot');if(box)box.innerHTML='<b>'+(report.ok?'Base íntegra':'Requiere atención')+'</b> · schema v'+report.schema_version+' · '+Math.round((report.bytes||0)/1024)+' KB'+(report.foreign_key_issues?.length?' · '+report.foreign_key_issues.length+' problemas FK':'');if(select){select.innerHTML='<option value="">Selecciona un snapshot</option>'+(report.snapshots||[]).map(x=>'<option value="'+esc(x.name)+'">'+esc(x.name)+' · '+Math.round(x.bytes/1024)+' KB</option>').join('');}}
 if($('#db-diagnose'))$('#db-diagnose').onclick=()=>guarded(async()=>{await refreshRecovery();toast('Diagnóstico local completado.');});
 if($('#db-snapshot'))$('#db-snapshot').onclick=()=>guarded(async()=>{const r=await api('/system/recovery/snapshot','POST',{});await refreshRecovery();toast(r.snapshot?'Snapshot creado.':'No había datos que respaldar.');});
 if($('#db-restore'))$('#db-restore').onclick=()=>guarded(async()=>{const name=$('#recovery-snapshot').value;if(!name)throw new Error('Selecciona un snapshot.');if(confirm('¿Restaurar '+name+'? Allen creará primero una copia de seguridad del estado actual.')){await api('/system/recovery/restore','POST',{snapshot:name});toast('Snapshot restaurado. Recargando ALLEN…');location.reload();}});
 if($('#db-health'))refreshRecovery().catch(()=>{});
}
function privacyPage(){return heading('Tu aprendizaje te pertenece','Sin cuentas en la nube. Sin anuncios. Sin seguimiento.')+`<section class="panel reading"><h2>Allen funciona dentro de este dispositivo.</h2><p>No necesitamos enviar tus conversaciones a Internet. El modelo se consulta exclusivamente por una dirección local; no usamos fuentes, imágenes ni scripts de una CDN.</p><h2>Tú eliges qué guardar</h2><p>Tu información educativa permanece local. El historial se conserva ${state.settings.retention_days} días como máximo, con limpieza al iniciar o consultar conversaciones. Si desactivas «Guardar historial», se borran las conversaciones guardadas de todos los perfiles. La conversación en pantalla dura hasta recargar o limpiarla.</p><p>Los perfiles, resultados, tarjetas y progreso permanecen hasta que los elimines. En Windows se guardan en %LOCALAPPDATA%\\ALLEN, fuera de la carpeta del proyecto y de OneDrive. Quien tenga acceso a tu cuenta de Windows puede acceder a estos datos; los perfiles no son cuentas protegidas por contraseña.</p><h2>Aprender con cuidado</h2><p>Allen usa reglas educativas y filtros básicos. Pueden cometer errores o no detectar una pregunta peligrosa. No sustituyen la supervisión de una persona adulta ni un servicio de ayuda profesional. Para temas importantes, consulta a tu docente o una fuente de confianza.</p><h2>Sobre la conexión</h2><p>El navegador informa si hay red; no comprobamos Internet mediante servicios externos. La instalación inicial y la descarga del modelo sí requieren conexión. Después, los módulos locales funcionan sin ella.</p><button data-page="Configuración">Cambiar mis preferencias</button></section><section class="panel"><h2>Eliminar todos mis datos</h2><p class="muted">Elimina el perfil activo «${esc(profile().name)}», sus conversaciones, memoria educativa, respuestas guardadas, tarjetas, quizzes, sesiones y progreso. También se eliminan tus bibliotecas importadas. Los otros perfiles y las lecturas incluidas con ALLEN se conservan.</p><button class="danger" id="erase-profile">Eliminar todos mis datos de este perfil</button><p class="muted">No se pueden retirar copias de seguridad que hayas hecho por separado.</p></section>`;}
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
 if(state.license?.required&&!state.license?.active){licenseGate(state.license);return false;}
 if(data.teacher_security?.required&&data.teacher_security.configured===false){teacherSetupGate();return false;}
 document.body.classList.remove('license-locked');
 $('#profile-select').closest('label')?.classList.remove('hidden');
 if(!state.profiles.length)throw new Error('ALLEN no encontró perfiles locales.');
 if(!state.profiles.some(p=>p.id===state.profile))state.profile=state.profiles[0].id;
 updateProfiles();applyAppearance();return true;
}
setInterval(()=>{if(!document.hidden&&Date.now()-lastActivity<60000&&!['Inicio','Configuración','Privacidad','Progreso','Docente'].includes(state.page)){api('/study','POST',{profile_id:state.profile,subject:state.page==='Tutor'?($('#chat-subject')?.value||'Tutor'):state.page,seconds:30}).catch(()=>{});}},30000);
await guarded(async()=>{const ready=await bootstrap();if(!ready)return;state.page=decodeURIComponent(location.hash.slice(1))||'Inicio';await render();state.model=await api('/model/status');document.querySelectorAll('.ai-state').forEach(el=>{el.textContent=state.model.connected?'IA LOCAL ACTIVA':'IA local sin conectar';el.classList.toggle('green',state.model.connected);});if(state.model.connected)document.querySelector('.model-notice')?.remove();if($('#model-health'))$('#model-health').textContent=state.model.state;document.querySelectorAll('.model-description').forEach(el=>el.textContent=state.model.connected?'Tu modelo local está listo.':'Las respuestas libres necesitan conectar un modelo local.');});

/* --- Aprender: página reconstruida desde allen-aprender.html --- */
const APPRENDER_HTML="<svg class=\"sprite\" width=\"0\" height=\"0\"><defs><path id=\"sp\" fill=\"currentColor\" d=\"M12 1c1 6 5 10 11 11-6 1-10 5-11 11-1-6-5-10-11-11 6-1 10-5 11-11z\"/><path id=\"ht\" fill=\"currentColor\" d=\"M12 21C4 14 2 10 2 7a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 3-2 7-10 14z\"/><circle id=\"rg\" r=\"8\" cx=\"12\" cy=\"12\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3.5\"/><path id=\"st\" fill=\"currentColor\" d=\"M12 2l2.9 6.6 7.1.7-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.3l7.1-.7z\"/></defs></svg>\n<div class=\"aprender\">\n<div class=\"deco\" aria-hidden=\"true\"><svg class=\"apd1 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd2 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd3 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd4 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd5 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd6 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><span class=\"apd7 dc dot\"></span><span class=\"apd8 dc dot\"></span><span class=\"apd9 dc dot\"></span><span class=\"apd10 dc dot\"></span><span class=\"apd11 dc dot\"></span><svg class=\"apd12 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd13 dc\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd14 dc\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"apd15 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd16 dc\" viewBox=\"0 0 24 24\"><use href=\"#rg\"/></svg><svg class=\"apd17 dc\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd18 dc\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd19 dc\" viewBox=\"0 0 24 24\"><use href=\"#rg\"/></svg><svg class=\"apd20 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd21 dc\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"apd22 dc\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd23 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd24 dc\" viewBox=\"0 0 24 24\"><use href=\"#rg\"/></svg><svg class=\"apd25 dc\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd26 dc\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"apd27 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd28 dc\" viewBox=\"0 0 24 24\"><use href=\"#rg\"/></svg><svg class=\"apd29 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd30 dc\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"apd31 dc\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd32 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd33 dc\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd34 dc\" viewBox=\"0 0 24 24\"><use href=\"#rg\"/></svg><svg class=\"apd35 dc\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd36 fall\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd37 fall\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd38 fall\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"apd39 fall\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd40 fall\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd41 fall\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"apd42 fall\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"apd43 fall\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"apd44 fall\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg><svg class=\"apd45 fall\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><span class=\"apd46 comet\"></span><span class=\"apd47 comet\"></span><span class=\"apd48 comet\"></span><svg class=\"wave\" viewBox=\"0 0 1440 120\" preserveAspectRatio=\"none\"><path fill=\"#FFE9CF\" d=\"M0 60c180-50 360-50 540 0s360 50 540 0 270-30 360-10v70H0z\"/><path fill=\"#FFDDB5\" d=\"M0 90c200-40 420-40 640 0s480 30 800-10v40H0z\"/></svg>\n\n</div>\n<div class=\"wrap\">\n<section class=\"hero\"><i class=\"aph1 hs pl\"></i><i class=\"aph2 hs pp\"></i><svg class=\"aph3 hd\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"aph4 hd\" viewBox=\"0 0 24 24\"><use href=\"#st\"/></svg><svg class=\"aph5 hd\" viewBox=\"0 0 24 24\"><use href=\"#sp\"/></svg><svg class=\"aph6 hd\" viewBox=\"0 0 24 24\"><use href=\"#ht\"/></svg>\n<div class=\"txt\"><h1>Sigue tu curiosidad</h1><span class=\"pill\">Elige una materia y empezamos</span>\n<form class=\"ask\" id=\"aprender-buscar\"><input id=\"aprender-input\" aria-label=\"Buscar una materia\" placeholder=\"Buscar una materia…\" maxlength=\"60\"><button type=\"button\" class=\"go2\" id=\"aprender-buscar-btn\">Buscar</button></form></div>\n<div class=\"mas\"><span class=\"mas-silueta\" aria-hidden=\"true\"></span><img src=\"/static/assets/aprender/allen-libro.png\" alt=\"Allen con un lápiz\"></div></section></div>\n\n<section class=\"steps\" aria-label=\"Cómo aprendemos\">\n<div><b>1</b>Te explico la idea</div><i></i><div><b>2</b>Vemos un ejemplo</div><i></i><div><b>3</b>Tú respondes una pregunta</div></section>\n\n<section class=\"sec\"><h2>Herramientas de Allen</h2><div class=\"tools\"><button class=\"tl\" data-tool=\"Método Allen\"><span class=\"te\">✨</span><span><b>Cómo estudiar con Allen</b><br>Recuerda, explica y repasa</span></button><button class=\"tl\" data-tool=\"Explicar\"><span class=\"te\">💡</span><span><b>Explicaciones sencillas</b><br>Mira una idea de otra forma</span></button><button class=\"tl\" data-tool=\"Resumir\"><span class=\"te\">📚</span><span><b>Organiza tus apuntes</b><br>Convierte tus textos en una guía</span></button></div></section>\n\n<section class=\"sec\"><h2>Materias</h2>\n<div class=\"chips\" role=\"group\" aria-label=\"Filtrar\"><button class=\"chip\" aria-pressed=\"true\" data-f=\"todas\">Todas</button><button class=\"chip\" aria-pressed=\"false\" data-f=\"escuela\">Escuela</button><button class=\"chip\" aria-pressed=\"false\" data-f=\"tecnologia\">Tecnología</button><button class=\"chip\" aria-pressed=\"false\" data-f=\"estudiar\">Estudiar mejor</button></div>\n<div class=\"grid\" id=\"grid\"><div class=\"cd\" data-cat=\"escuela\" data-n=\"matemáticas\"><button type=\"button\" data-subject=\"matemáticas\"><span class=\"ic\">🔢</span><h3>Matemáticas</h3><p>Números, formas y retos</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"escuela\" data-n=\"ciencias\"><button type=\"button\" data-subject=\"ciencias\"><span class=\"ic\">🔬</span><h3>Ciencias</h3><p>Descubre cómo funciona el mundo</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"escuela\" data-n=\"inglés\"><button type=\"button\" data-subject=\"inglés\"><span class=\"ic\">🔤</span><h3>Inglés</h3><p>Palabras nuevas, paso a paso</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"escuela\" data-n=\"español\"><button type=\"button\" data-subject=\"español\"><span class=\"ic\">📖</span><h3>Español</h3><p>Lee, escribe y cuenta historias</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"escuela\" data-n=\"historia\"><button type=\"button\" data-subject=\"historia\"><span class=\"ic\">🏛️</span><h3>Historia</h3><p>Viaja al pasado</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"escuela\" data-n=\"geografía\"><button type=\"button\" data-subject=\"geografía\"><span class=\"ic\">🧭</span><h3>Geografía</h3><p>Países, mapas y paisajes</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"tecnologia\" data-n=\"programación\"><button type=\"button\" data-subject=\"programación\"><span class=\"ic\">💻</span><h3>Programación</h3><p>Crea tus primeros programas</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"tecnologia\" data-n=\"tecnología\"><button type=\"button\" data-subject=\"tecnología\"><span class=\"ic\">🔧</span><h3>Tecnología</h3><p>Cómo funcionan las cosas</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"tecnologia\" data-n=\"redes\"><button type=\"button\" data-subject=\"redes\"><span class=\"ic\">🌐</span><h3>Redes</h3><p>Cómo viaja Internet</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"tecnologia\" data-n=\"ciberseguridad\"><button type=\"button\" data-subject=\"ciberseguridad\"><span class=\"ic\">🛡️</span><h3>Ciberseguridad</h3><p>Protégete en línea</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"tecnologia\" data-n=\"ia\"><button type=\"button\" data-subject=\"ia\"><span class=\"ic\">🤖</span><h3>IA</h3><p>Conoce a las máquinas que piensan</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"estudiar\" data-n=\"estudio\"><button type=\"button\" data-subject=\"estudio\"><span class=\"ic\">📝</span><h3>Estudio</h3><p>Trucos para recordar más</p><span class=\"go\">¡Vamos!</span></button></div><div class=\"cd\" data-cat=\"estudiar\" data-n=\"pensamiento crítico\"><button type=\"button\" data-subject=\"pensamiento crítico\"><span class=\"ic\">🧩</span><h3>Pensamiento crítico</h3><p>Aprende a hacer buenas preguntas</p><span class=\"go\">¡Vamos!</span></button></div></div><p id=\"vacio\" hidden>No encontré esa materia. ¡Prueba con otra palabra!</p></section>\n\n\n</div>\n</div>";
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
const PRACTICAR_HTML="<div class=\"practicar\"><div class=\"pr1\">\n<svg class=\"pr2\" aria-hidden=\"true\" viewBox=\"0 0 124 52\"><path d=\"M20 50 C0 50 0 22 24 22 C26 0 62 -4 70 18 C90 6 112 22 102 36 C124 36 122 50 104 50 Z\" fill=\"#FFFFFF\"></path></svg>\n<svg class=\"pr3\" aria-hidden=\"true\" viewBox=\"0 0 124 52\"><path d=\"M20 50 C0 50 0 22 24 22 C26 0 62 -4 70 18 C90 6 112 22 102 36 C124 36 122 50 104 50 Z\" fill=\"#FFFFFF\"></path></svg>\n<svg class=\"pr4\" aria-hidden=\"true\" viewBox=\"0 0 124 52\"><path d=\"M20 50 C0 50 0 22 24 22 C26 0 62 -4 70 18 C90 6 112 22 102 36 C124 36 122 50 104 50 Z\" fill=\"#FFFFFF\"></path></svg>\n<svg class=\"pr5\" aria-hidden=\"true\" viewBox=\"0 0 124 52\"><path d=\"M20 50 C0 50 0 22 24 22 C26 0 62 -4 70 18 C90 6 112 22 102 36 C124 36 122 50 104 50 Z\" fill=\"#FFFFFF\"></path></svg>\n<svg class=\"pr6\" aria-hidden=\"true\" viewBox=\"-12 -12 24 24\"><path d=\"M0 -11l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z\" fill=\"#FFC233\"></path></svg>\n<svg class=\"pr7\" aria-hidden=\"true\" viewBox=\"-12 -12 24 24\"><path d=\"M0 -11l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z\" fill=\"#FFC233\"></path></svg>\n<svg class=\"pr8\" aria-hidden=\"true\" viewBox=\"-12 -12 24 24\"><path d=\"M0 -11l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z\" fill=\"#FFC233\"></path></svg>\n<svg class=\"pr9\" aria-hidden=\"true\" viewBox=\"-12 -12 24 24\"><path d=\"M0 -11l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z\" fill=\"#FFC233\"></path></svg>\n<svg class=\"pr10\" aria-hidden=\"true\" viewBox=\"0 0 1200 200\" preserveAspectRatio=\"none\"><path d=\"M0 80 Q250 -20 520 90 T1200 60 V200 H0Z\" fill=\"#A8E0B4\"></path><path d=\"M0 150 Q350 60 700 140 T1200 120 V200 H0Z\" fill=\"#FFE3BC\"></path></svg>\n<img class=\"pr11\" src=\"/static/assets/practicar/mono-fondo.webp\" alt=\"\" aria-hidden=\"true\">\n<img class=\"pr12\" src=\"/static/assets/practicar/mono-fondo.webp\" alt=\"\" aria-hidden=\"true\">\n<img class=\"pr13\" src=\"/static/assets/practicar/mono-fondo.webp\" alt=\"\" aria-hidden=\"true\">\n<img class=\"pr14\" src=\"/static/assets/practicar/mono-fondo.webp\" alt=\"\" aria-hidden=\"true\">\n\n\n<main class=\"pr22\" id=\"practicar\">\n<section class=\"pr23\">\n<svg class=\"pr24\" aria-hidden=\"true\" viewBox=\"0 0 100 100\" preserveAspectRatio=\"none\"><path d=\"M5.0 6.0 Q10.6 -5.2 16.2 6.0 Q21.9 -5.2 27.5 6.0 Q33.1 -5.2 38.8 6.0 Q44.4 -5.2 50.0 6.0 Q55.6 -5.2 61.2 6.0 Q66.9 -5.2 72.5 6.0 Q78.1 -5.2 83.8 6.0 Q89.4 -5.2 95.0 6.0 Q104.0 20.7 95.0 35.3 Q104.0 50.0 95.0 64.7 Q104.0 79.3 95.0 94.0 Q89.4 105.2 83.8 94.0 Q78.1 105.2 72.5 94.0 Q66.9 105.2 61.2 94.0 Q55.6 105.2 50.0 94.0 Q44.4 105.2 38.8 94.0 Q33.1 105.2 27.5 94.0 Q21.9 105.2 16.2 94.0 Q10.6 105.2 5.0 94.0 Q-4.0 79.3 5.0 64.7 Q-4.0 50.0 5.0 35.3 Q-4.0 20.7 5.0 6.0Z\" fill=\"#FF7A1A\"></path></svg>\n<div class=\"pr25\">\n<h1 class=\"pr26\">Cada intento<br>te hace crecer</h1>\n<div class=\"pr27\">¿Cómo quieres practicar hoy?</div>\n</div>\n<img class=\"pr28\" src=\"/static/assets/practicar/allen-lupa.webp\" alt=\"Allen con una lupa\">\n</section>\n\n<section class=\"pr29\" aria-label=\"Formas de practicar\">\n<a href=\"#Aventura\" class=\"pr30 flota\">\n<svg class=\"pr24\" aria-hidden=\"true\" viewBox=\"0 0 100 100\" preserveAspectRatio=\"none\"><path d=\"M5.0 6.0 Q16.2 -5.2 27.5 6.0 Q38.8 -5.2 50.0 6.0 Q61.2 -5.2 72.5 6.0 Q83.8 -5.2 95.0 6.0 Q104.0 20.7 95.0 35.3 Q104.0 50.0 95.0 64.7 Q104.0 79.3 95.0 94.0 Q83.8 105.2 72.5 94.0 Q61.2 105.2 50.0 94.0 Q38.8 105.2 27.5 94.0 Q16.2 105.2 5.0 94.0 Q-4.0 79.3 5.0 64.7 Q-4.0 50.0 5.0 35.3 Q-4.0 20.7 5.0 6.0Z\" fill=\"#FFD23F\"></path></svg>\n<span class=\"pr31\">\n<img class=\"pr32\" src=\"/static/assets/practicar/aventura.webp\" alt=\"\">\n<span class=\"pr33\"><h2 class=\"pr34\">Aventura</h2><span>Resuelve una misión paso a paso.</span><span class=\"pr35\">Empezar ›</span></span>\n</span>\n</a>\n<a href=\"#Quiz\" class=\"pr36 flota\">\n<svg class=\"pr24\" aria-hidden=\"true\" viewBox=\"0 0 100 100\" preserveAspectRatio=\"none\"><path d=\"M96.0 50.0 C96.7 56.1 97.6 64.8 97.9 69.2 C98.2 73.6 98.2 74.5 97.8 76.4 C97.3 78.3 96.3 79.4 95.4 80.5 C94.4 81.6 92.9 82.0 91.9 82.7 C90.9 83.4 89.8 83.9 89.1 84.7 C88.4 85.6 88.1 86.6 87.8 87.8 C87.4 89.0 87.5 90.5 87.1 91.8 C86.7 93.0 86.3 94.4 85.3 95.2 C84.4 96.1 83.1 96.6 81.4 96.7 C79.8 96.8 77.7 96.4 75.4 96.0 C73.1 95.5 72.0 94.7 67.8 94.2 C63.5 93.8 55.9 93.4 50.0 93.4 C44.1 93.4 36.5 93.8 32.2 94.2 C28.0 94.7 26.9 95.5 24.6 96.0 C22.3 96.4 20.2 96.8 18.6 96.7 C16.9 96.6 15.6 96.1 14.7 95.2 C13.7 94.4 13.3 93.0 12.9 91.8 C12.5 90.5 12.6 89.0 12.2 87.8 C11.9 86.6 11.6 85.6 10.9 84.7 C10.2 83.9 9.1 83.4 8.1 82.7 C7.1 82.0 5.6 81.6 4.6 80.5 C3.7 79.4 2.7 78.3 2.2 76.4 C1.8 74.5 1.8 73.6 2.1 69.2 C2.4 64.8 3.3 56.1 4.0 50.0 C4.7 43.9 5.7 36.4 6.2 32.4 C6.8 28.5 7.1 28.3 7.2 26.3 C7.2 24.4 6.8 22.6 6.6 20.8 C6.3 19.0 5.7 17.0 5.7 15.4 C5.6 13.8 5.7 12.2 6.2 11.1 C6.8 10.1 7.9 9.5 9.1 9.1 C10.3 8.7 12.0 8.9 13.5 8.9 C15.0 8.8 16.6 9.1 18.0 9.0 C19.3 8.8 20.5 8.5 21.7 7.9 C22.9 7.3 23.8 6.3 25.3 5.4 C26.9 4.5 26.9 3.3 31.0 2.6 C35.1 1.9 43.7 1.4 50.0 1.4 C56.3 1.4 64.9 1.9 69.0 2.6 C73.1 3.3 73.1 4.5 74.7 5.4 C76.2 6.3 77.1 7.3 78.3 7.9 C79.5 8.5 80.7 8.8 82.0 9.0 C83.4 9.1 85.0 8.8 86.5 8.9 C88.0 8.9 89.7 8.7 90.9 9.1 C92.1 9.5 93.2 10.1 93.8 11.1 C94.3 12.2 94.4 13.8 94.3 15.4 C94.3 17.0 93.7 19.0 93.4 20.8 C93.2 22.6 92.8 24.4 92.8 26.3 C92.9 28.3 93.2 28.5 93.8 32.4 C94.3 36.4 95.3 43.9 96.0 50.0Z\" fill=\"#7DDCCB\"></path></svg>\n<span class=\"pr31\">\n<img class=\"pr37\" src=\"/static/assets/practicar/quiz.webp\" alt=\"\">\n<span class=\"pr33\"><h2 class=\"pr34\">Quiz</h2><span>De 1 a 10 preguntas con explicación.</span><span class=\"pr35\">Empezar ›</span></span>\n</span>\n</a>\n<a href=\"#Tarjetas\" class=\"pr38 flota\">\n<svg class=\"pr24\" aria-hidden=\"true\" viewBox=\"0 0 100 100\" preserveAspectRatio=\"none\"><path d=\"M5.0 6.0 Q20.0 -5.2 35.0 6.0 Q50.0 -5.2 65.0 6.0 Q80.0 -5.2 95.0 6.0 Q104.0 17.0 95.0 28.0 Q104.0 39.0 95.0 50.0 Q104.0 61.0 95.0 72.0 Q104.0 83.0 95.0 94.0 Q80.0 105.2 65.0 94.0 Q50.0 105.2 35.0 94.0 Q20.0 105.2 5.0 94.0 Q-4.0 83.0 5.0 72.0 Q-4.0 61.0 5.0 50.0 Q-4.0 39.0 5.0 28.0 Q-4.0 17.0 5.0 6.0Z\" fill=\"#FFFFFF\"></path></svg>\n<span class=\"pr39\">\n<img class=\"pr40\" src=\"/static/assets/practicar/flashcards.webp\" alt=\"\"><h2 class=\"pr41\">Flashcards</h2><span>Tarjetas con tus apuntes.</span><span class=\"pr42\">Empezar ›</span>\n</span>\n</a>\n<a href=\"#Matemáticas\" class=\"pr43 flota\">\n<svg class=\"pr24\" aria-hidden=\"true\" viewBox=\"0 0 100 100\" preserveAspectRatio=\"none\"><path d=\"M98.4 50.0 C98.8 56.3 98.8 65.2 98.3 69.4 C97.8 73.6 96.4 73.6 95.4 75.1 C94.4 76.6 92.9 77.2 92.1 78.3 C91.3 79.5 90.9 80.5 90.8 81.9 C90.7 83.2 91.2 85.1 91.3 86.7 C91.4 88.3 91.8 90.2 91.4 91.4 C90.9 92.5 90.0 93.4 88.8 93.7 C87.5 94.0 85.5 93.5 83.8 93.2 C82.0 93.0 80.0 92.2 78.3 92.1 C76.6 92.0 75.3 92.2 73.7 92.8 C72.0 93.4 72.3 94.8 68.3 95.7 C64.4 96.6 56.3 97.9 50.0 98.4 C43.7 98.8 34.8 98.8 30.6 98.3 C26.4 97.8 26.4 96.4 24.9 95.4 C23.4 94.4 22.8 92.9 21.7 92.1 C20.5 91.3 19.5 90.9 18.1 90.8 C16.8 90.7 14.9 91.2 13.3 91.3 C11.7 91.4 9.8 91.8 8.6 91.4 C7.5 90.9 6.6 90.0 6.3 88.8 C6.0 87.5 6.5 85.5 6.8 83.8 C7.0 82.0 7.8 80.0 7.9 78.3 C8.0 76.6 7.8 75.3 7.2 73.7 C6.6 72.0 5.2 72.3 4.3 68.3 C3.4 64.4 2.1 56.3 1.6 50.0 C1.2 43.7 1.2 34.8 1.7 30.6 C2.2 26.4 3.6 26.4 4.6 24.9 C5.6 23.4 7.1 22.8 7.9 21.7 C8.7 20.5 9.1 19.5 9.2 18.1 C9.3 16.8 8.8 14.9 8.7 13.3 C8.6 11.7 8.2 9.8 8.6 8.6 C9.1 7.5 10.0 6.6 11.2 6.3 C12.5 6.0 14.5 6.5 16.2 6.8 C18.0 7.0 20.0 7.8 21.7 7.9 C23.4 8.0 24.7 7.8 26.3 7.2 C28.0 6.6 27.7 5.2 31.7 4.3 C35.6 3.4 43.7 2.1 50.0 1.6 C56.3 1.2 65.2 1.2 69.4 1.7 C73.6 2.2 73.6 3.6 75.1 4.6 C76.6 5.6 77.2 7.1 78.3 7.9 C79.5 8.7 80.5 9.1 81.9 9.2 C83.2 9.3 85.1 8.8 86.7 8.7 C88.3 8.6 90.2 8.2 91.4 8.6 C92.5 9.1 93.4 10.0 93.7 11.2 C94.0 12.5 93.5 14.5 93.2 16.2 C93.0 18.0 92.2 20.0 92.1 21.7 C92.0 23.4 92.2 24.7 92.8 26.3 C93.4 28.0 94.8 27.7 95.7 31.7 C96.6 35.6 97.9 43.7 98.4 50.0Z\" fill=\"#FFAB99\"></path></svg>\n<span class=\"pr39\">\n<img class=\"pr40\" src=\"/static/assets/practicar/ejercicios.webp\" alt=\"\"><h2 class=\"pr41\">Ejercicios</h2><span>Un problema a la vez, sin prisas.</span><span class=\"pr35\">Empezar ›</span>\n</span>\n</a>\n<a href=\"#Tutor\" class=\"pr44 flota\">\n<svg class=\"pr24\" aria-hidden=\"true\" viewBox=\"0 0 100 100\" preserveAspectRatio=\"none\"><path d=\"M20 14 C24 2 42 2 50 8 C58 2 76 2 80 14 C94 10 102 28 94 38 C100 56 98 82 84 94 C64 101 36 101 16 94 C2 82 0 56 6 38 C-2 28 6 10 20 14Z\" fill=\"#FFD9A8\"></path></svg>\n<span class=\"pr39\">\n<span class=\"pr45\"><img class=\"pr46\" src=\"/static/assets/practicar/tutor.webp\" alt=\"\"></span><h2 class=\"pr41\">Tutor</h2><span>Pide una pista y descubre el siguiente paso.</span><span class=\"pr35\">Empezar ›</span>\n</span>\n</a>\n</section>\n<div class=\"pr47\">Hecho para mentes curiosas. Aprende a tu ritmo, estés donde estés.</div>\n</main>\n</div>\n</div>";
function practicarPage(){return PRACTICAR_HTML;}
function bindPracticar(){content.querySelectorAll('.practicar a').forEach(a=>{a.onclick=e=>{e.preventDefault();go(decodeURIComponent(a.getAttribute('href').slice(1)));};});}
