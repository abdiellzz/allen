import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';

const html = await readFile(new URL('../frontend/index.html', import.meta.url), 'utf8');
const app = await readFile(new URL('../frontend/app.js', import.meta.url), 'utf8');
const styles = await readFile(new URL('../frontend/styles/cloud-sync.css', import.meta.url), 'utf8');
const mascot = new URL('../frontend/assets/cloud-login/allen.webp', import.meta.url);

test('preloads the login mascot and fonts alongside the app shell', () => {
  assert.match(html, /rel="preload" href="\/static\/assets\/cloud-login\/allen\.webp" as="image" fetchpriority="high"/);
  assert.match(html, /fredoka-latin\.woff2" as="font" type="font\/woff2" crossorigin/);
  assert.match(html, /nunito-latin\.woff2" as="font" type="font\/woff2" crossorigin/);
  assert.match(html, /\/static\/styles\/cloud-sync\.css/);
});

test('loads the optimized mascot eagerly without changing account actions', async () => {
  const bytes = (await stat(mascot)).size;
  assert.ok(bytes < 100_000, `optimized mascot must remain under 100 KB, got ${bytes}`);
  assert.match(app, /allen\.webp[^>]+loading="eager" fetchpriority="high" decoding="async"/);
  assert.match(app, /cloudSync\.signUp\(/);
  assert.match(app, /cloudSync\.signIn\(/);
  assert.doesNotMatch(app, /cloud-login\/allen\.png/);
});

test('keeps mobile layout and reduced-motion support', () => {
  assert.match(styles, /@media\(max-width:980px\)/);
  assert.match(styles, /@media\(prefers-reduced-motion:reduce\)/);
});
