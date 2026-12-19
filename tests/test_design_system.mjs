import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const exists = path => fs.existsSync(new URL(`../${path}`, import.meta.url));
const tokenSource = read('frontend/styles/tokens.css');
const desktop = read('frontend/app.js');

function luminance(hex) {
  const values = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}
function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

test('desktop and fair mode use the same design-token vocabulary', () => {
  for (const role of ['--allen-canvas', '--allen-surface', '--allen-ink', '--allen-brand', '--allen-accent', '--allen-focus-on-dark', '--allen-space-2', '--allen-control-size']) {
    assert.ok(tokenSource.includes(role), `missing token ${role}`);
  }
});

test('both application entry points load shared tokens before local styles', () => {
  for (const page of ['frontend/index.html', 'frontend/fair.html']) {
    const html = read(page);
    const tokenAt = html.indexOf('styles/tokens.css');
    const localAt = html.search(/styles\/redesign\.css|fair\.css/);
    assert.ok(tokenAt >= 0 && tokenAt < localAt, `${page} loads tokens too late`);
  }
});

test('fair mode uses the product tokens and shared visual language', () => {
  const fair = read('frontend/fair.html');
  assert.ok(fair.indexOf('styles/tokens.css') < fair.indexOf('fair.css'));
  const fairCss = read('frontend/fair-redesign.css');
  assert.ok(fairCss.includes('var(--allen-brand)'));
  assert.ok(fairCss.includes('var(--allen-surface)'));
});

test('desktop command navigation supports arrows, active descendant and focus containment', () => {
  for (const signal of ['aria-activedescendant', 'aria-selected', 'ArrowDown', 'ArrowUp', "e.key==='Tab'", 'navigationFocusPending', 'focusPageHeading', 'document.title']) {
    assert.ok(desktop.includes(signal), `missing desktop behavior: ${signal}`);
  }
});

test('dark themes cover learning, feedback, game and error surfaces', () => {
  const desktopCss = read('frontend/styles/redesign.css');
  for (const selector of ['.answer-option', '.flashcard', '.plan-allen-shell', '.teacher-analytics', '#quiz-body .feedback', 'button.danger', 'html.contrast .v3-home-hero']) {
    assert.ok(desktopCss.includes(selector), `missing dark surface ${selector}`);
  }
});

test('cloud and desktop share one frontend without the retired mobile bundle', () => {
  for (const path of [
    'android', 'public', '.vercelignore', 'backend/mobile_tutor.py',
    'scripts/export_mobile_catalogue.mjs', '.github/workflows/android-apk.yml',
    '.agents/skills/apk-build', '.agents/skills/apk-review',
  ]) {
    assert.equal(exists(path), false, `${path} should not exist`);
  }
  const deployment = JSON.parse(read('vercel.json'));
  assert.ok(deployment.rewrites.some(r => r.source === '/(.*)' && r.destination.startsWith('/api/index?')));
  assert.ok(exists('api/index.py'));
  assert.match(read('frontend/index.html'), /name="viewport" content="width=device-width/);
  const backend = read('backend/app.py');
  assert.doesNotMatch(backend, /\/mobile|mobile_tutor|public'\s*\/\s*'mobile|RedirectResponse\('\/mobile\//);
  for (const page of ['frontend/index.html', 'frontend/fair.html']) {
    assert.doesNotMatch(read(page), /mobile|android/i);
  }
});

test('critical token pairs meet WCAG AA contrast for text and controls', () => {
  const pairs = [
    ['#18221e', '#f3f6f2', 4.5],
    ['#58665e', '#ffffff', 4.5],
    ['#ffffff', '#1f5b49', 4.5],
    ['#ffffff', '#a94f18', 4.5],
    ['#b3c9bf', '#153b31', 4.5],
    ['#86a79b', '#153b31', 4.5],
    ['#963e31', '#fff0ec', 4.5],
    ['#a94f18', '#ffffff', 3],
    ['#f2b184', '#153b31', 3],
    ['#d27b47', '#173f35', 3],
    ['#edf3ef', '#18201c', 4.5],
    ['#f0a393', '#1c2621', 4.5],
    ['#96cbb2', '#23372d', 4.5],
    ['#b7d9c7', '#24392f', 4.5],
    ['#ffe7dc', '#3c2721', 4.5],
    ['#e5f1e9', '#20372c', 4.5],
    ['#f6e8d7', '#382e21', 4.5],
  ];
  for (const [foreground, background, minimum] of pairs) {
    assert.ok(contrast(foreground, background) >= minimum, `${foreground} on ${background}`);
  }
});
