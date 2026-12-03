import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { mock, test } from 'node:test';
import { JSDOM } from 'jsdom';

let auth;
let observer;
let reauth;
let deleteAuth;
let deleteRanking;
const player = { uid: 'player-1', email: 'player@example.com' };
mock.module('firebase/app', { exports: { initializeApp: () => ({}) } });
mock.module('firebase/auth', { exports: {
  browserSessionPersistence: {}, getAuth: () => auth,
  GoogleAuthProvider: class { setCustomParameters() {} },
  setPersistence: async () => {},
  onAuthStateChanged: (_auth, callback) => { observer = callback; callback(auth.currentUser); },
  signInWithPopup: async () => { auth.currentUser = player; observer(player); },
  signOut: async () => { auth.currentUser = null; observer(null); },
  reauthenticateWithPopup: (...args) => reauth(...args),
  deleteUser: (...args) => deleteAuth(...args),
} });
mock.module('firebase/database', { exports: {
  getDatabase: () => ({}), ref: (_database, path) => path,
  remove: (...args) => deleteRanking(...args),
} });
const { mountAccountDeletion } = await import('../_src/account-deletion.mjs');
const html = await readFile(new URL('../delete-account.html', import.meta.url), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));

async function page(user = player) {
  const dom = new JSDOM(html, { url: 'https://nenek-trivia.web.app/delete-account/' });
  globalThis.window = dom.window;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ projectId: 'nenek-trivia', apiKey: 'test', authDomain: 'nenek-trivia.firebaseapp.com', databaseURL: 'https://nenek-trivia.firebaseio.com' }) });
  auth = { currentUser: user };
  const deleted = [];
  reauth = async () => {};
  deleteRanking = async path => { deleted.push(path); };
  deleteAuth = async user => { deleted.push(user.uid); auth.currentUser = null; observer(null); };
  const root = dom.window.document.querySelector('[data-account-deletion]');
  await mountAccountDeletion(root);
  const find = name => root.querySelector(`[data-${name}]`);
  const confirm = () => { find('deletion-confirm').checked = true; find('deletion-confirm').dispatchEvent(new dom.window.Event('change')); };
  const submit = () => find('deletion-form').dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
  return { dom, root, find, confirm, submit, deleted };
}

test('sign-in displays the selected email and requires fresh explicit consent', async () => {
  const p = await page(null);
  assert.equal(p.find('account-details').hidden, true);
  p.find('sign-in').click();
  await tick();
  assert.equal(p.find('account-email').textContent, 'player@example.com');
  assert.equal(p.find('delete-account').disabled, true);
  p.submit();
  await tick();
  assert.deepEqual(p.deleted, []);
  p.confirm();
  assert.equal(p.find('delete-account').disabled, false);
});

test('confirmation submits once, disables controls in flight, then renders success', async () => {
  const p = await page();
  let finish;
  reauth = () => new Promise(resolve => { finish = resolve; });
  p.confirm(); p.submit(); p.submit();
  assert.equal(p.find('delete-account').disabled, true);
  assert.equal(p.find('sign-out').disabled, true);
  finish(); await tick();
  assert.deepEqual(p.deleted, ['honor/player-1', 'player-1']);
  assert.equal(p.find('deletion-controls').hidden, true);
  assert.match(p.find('deletion-status').textContent, /se eliminaron permanentemente/);
});

test('cancelled popup resets confirmation and preserves data', async () => {
  const p = await page();
  reauth = async () => { throw { code: 'auth/popup-closed-by-user' }; };
  p.confirm(); p.submit(); await tick();
  assert.match(p.find('deletion-status').textContent, /Se canceló/);
  assert.equal(p.find('deletion-confirm').checked, false);
  assert.equal(p.find('delete-account').disabled, true);
  assert.deepEqual(p.deleted, []);
});

test('database denial preserves Auth and shows useful error text', async () => {
  const p = await page();
  deleteRanking = async () => { throw { code: 'PERMISSION_DENIED' }; };
  p.confirm(); p.submit(); await tick();
  assert.deepEqual(p.deleted, []);
  assert.match(p.find('deletion-status').textContent, /No se pudo eliminar tu entrada/);
  assert.equal(auth.currentUser.uid, 'player-1');
});

test('partial cleanup stays visible if a subsequent retry is cancelled', async () => {
  const p = await page();
  deleteAuth = async () => { throw { code: 'auth/network-request-failed' }; };
  p.confirm(); p.submit(); await tick();
  assert.match(p.find('deletion-status').textContent, /ya fue eliminada/);
  reauth = async () => { throw { code: 'auth/popup-closed-by-user' }; };
  p.confirm(); p.submit(); await tick();
  assert.match(p.find('deletion-status').textContent, /ya fue eliminada/);
  assert.deepEqual(p.deleted, ['honor/player-1']);
});

test('switching accounts clears consent', async () => {
  const p = await page();
  p.confirm();
  p.find('sign-out').click(); await tick();
  assert.equal(p.find('deletion-confirm').checked, false);
  assert.equal(p.find('account-details').hidden, true);
  assert.equal(p.find('sign-in').hidden, false);
});

test('consent cannot transfer to another account before its Auth observer runs', async () => {
  const p = await page();
  p.confirm();
  auth.currentUser = { uid: 'another-player', email: 'other@example.com' };
  p.submit(); await tick();
  assert.deepEqual(p.deleted, []);
  assert.match(p.find('deletion-status').textContent, /La sesión cambió/);
});

test('invalid project configuration cannot enable account controls', async () => {
  const p = await page(null);
  p.find('deletion-controls').hidden = true;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ projectId: 'other-project' }) });
  await assert.rejects(mountAccountDeletion(p.root), /configuration incomplete/);
  assert.equal(p.find('deletion-controls').hidden, true);
});
