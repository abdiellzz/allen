import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {homeV2Extras} from '../frontend/components/v2.js';

const read=(path)=>fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('desktop loads the unified redesign after the legacy layers',()=>{
 const html=read('frontend/index.html');
 assert.ok(html.indexOf('styles/redesign.css')>html.indexOf('styles/v2.css'));
 const css=read('frontend/styles/redesign.css');
 for(const token of ['--rd-nav','--rd-canvas','--rd-brand','.home-dashboard','.home-rail','html[data-theme="dark"]']) assert.ok(css.includes(token));
});

test('desktop navigation is task-oriented and home has one primary next step',()=>{
 const app=read('frontend/app.js');
 assert.ok(app.includes("['INICIO','student'"));
 assert.ok(app.includes("['APRENDER','student'"));
 assert.ok(app.includes("['PRACTICAR','student'"));
 assert.ok(app.includes('home-dashboard'));
 assert.ok(app.includes('home-hero-actions'));
 assert.ok(app.includes('TU SIGUIENTE PASO')===false); // copy belongs to the shared learning components
});

test('home summary removes duplicate promotional panels',()=>{
 const html=homeV2Extras({progress:{minutes:12,xp:30},memory:{last_topic:'Fracciones'},recent:[]});
 assert.ok(html.includes('12 min'));
 assert.ok(html.includes('30 XP'));
 assert.ok(html.includes('Fracciones'));
 assert.ok(!html.includes('v2-home-grid'));
});

test('desktop entry points serve the same application without a redirect',()=>{
 const backend=read('backend/app.py');
 assert.ok(backend.includes("response=FileResponse(ROOT/'frontend/index.html')"));
 assert.ok(!backend.includes("RedirectResponse('/mobile/'"));
 const html=read('frontend/index.html');
 assert.ok(html.includes('id="content"'));
 assert.ok(html.includes('type="module" src="/static/app.js"'));
});
