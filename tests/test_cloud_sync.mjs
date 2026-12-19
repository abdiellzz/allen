import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudSync} from '../frontend/cloud-sync.js';

function memorySession() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
}

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {'Content-Type': 'application/json'},
});

test('cloud account stores session only in sessionStorage and logs out cleanly', async () => {
  globalThis.sessionStorage = memorySession();
  globalThis.location = {origin: 'https://allen.example'};
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({url, init});
    return jsonResponse({access_token: 'access', refresh_token: 'refresh', user: {id: 'user-1', email: 'learner@example.test'}});
  };
  const cloud = new CloudSync();
  assert.match(await cloud.signIn('learner@example.test', 'local-password'), /Sesión iniciada/);
  assert.equal(cloud.signedIn, true);
  assert.equal(cloud.email, 'learner@example.test');
  assert.equal(requests[0].url, 'https://gsuacnbifczkejubiodj.supabase.co/auth/v1/token?grant_type=password');
  assert.equal(JSON.parse(requests[0].init.body).password, 'local-password');
  await cloud.signOut();
  assert.equal(cloud.signedIn, false);
  assert.equal(sessionStorage.getItem('allen-cloud-session'), null);
});

test('cloud backup upserts only a sealed envelope under the authenticated account', async () => {
  globalThis.sessionStorage = memorySession();
  globalThis.location = {origin: 'https://allen.example'};
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({url, init});
    if (url.includes('/auth/v1/token')) return jsonResponse({access_token: 'access', refresh_token: 'refresh', user: {id: 'user-2', email: 'learner@example.test'}});
    return new Response(null, {status: 204});
  };
  const cloud = new CloudSync();
  await cloud.signIn('learner@example.test', 'local-password');
  const envelope = {format: 'allen-backup-encrypted', ciphertext: 'sealed'};
  await cloud.saveEncryptedBackup(envelope);
  const saved = requests[1];
  const body = JSON.parse(saved.init.body);
  assert.match(saved.url, /account_snapshots\?on_conflict=user_id$/);
  assert.equal(saved.init.headers.Authorization, 'Bearer access');
  assert.equal(saved.init.headers.Prefer, 'resolution=merge-duplicates,return=minimal');
  assert.deepEqual(body.snapshot.envelope, envelope);
  assert.equal(body.user_id, 'user-2');
});
