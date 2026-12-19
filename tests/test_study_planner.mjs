import test from 'node:test';
import assert from 'node:assert/strict';
import {planAllenPage} from '../frontend/components/study-session.js';

test('Plan Allen page exposes the required planning fields',()=>{
  const html=planAllenPage('Universidad / Técnico');
  for(const id of ['plan-subject','plan-topics','plan-deadline','plan-minutes','plan-level','plan-goal']) assert.ok(html.includes(id));
  assert.ok(html.includes('PLAN ALLEN'));
  assert.ok(html.toLowerCase().includes('estudio activo'));
});

import {renderPlan, bindSession} from '../frontend/components/study-session.js';

test('priority explanation is escaped and older plans still render',()=>{
  assert.doesNotMatch(renderPlan({days:[]}), /Empezamos con/);
  const html=renderPlan({plan:{priority:{topic:'<tema>',reasons:['<motivo>']},days:[]}});
  assert.match(html,/&lt;tema&gt;/);
  assert.match(html,/&lt;motivo&gt;/);
});

test('a rejected pause keeps the session open and offers a retry',async()=>{
  const stage={innerHTML:'sesión',setAttribute(){},removeAttribute(){}};
  let notice;
  bindSession(stage,{plan:{days:[{activities:[{}]}]}},{id:5},{
    profileId:1,api:async()=>{throw Error('offline');},toast:value=>notice=value
  });
  await stage.onclick({target:{closest:s=>s==='[data-end-session]'}});
  assert.equal(stage.innerHTML,'sesión');
  assert.match(notice,/guardado/);
});
