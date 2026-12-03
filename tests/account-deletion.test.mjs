import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAccountDeletion } from '../_src/account-deletion-flow.mjs';

function setup(overrides = {}) {
  const state = { user: { uid: 'player-1' }, ranking: true, account: true };
  const calls = [];
  const flow = createAccountDeletion({
    currentUser: () => state.user,
    reauthenticate: async (user) => { calls.push(['reauth', user.uid]); },
    removeLeaderboard: async (uid) => { calls.push(['ranking', uid]); state.ranking = false; },
    removeAccount: async (user) => { calls.push(['account', user.uid]); state.account = false; },
    ...overrides,
  });
  return { flow, state, calls };
}
const consent = { uid: 'player-1', confirmed: true };

test('requires explicit confirmation before any operation', async () => {
  const { flow, calls } = setup();
  await assert.rejects(flow.deleteAccount({ ...consent, confirmed: false }), { code: 'deletion/confirmation-required' });
  assert.deepEqual(calls, []);
});

test('rejects absent and mismatched signed-in users', async () => {
  const { flow, state, calls } = setup();
  state.user = null;
  await assert.rejects(flow.deleteAccount(consent), { code: 'deletion/account-changed' });
  state.user = { uid: 'another-player' };
  await assert.rejects(flow.deleteAccount(consent), { code: 'deletion/account-changed' });
  assert.deepEqual(calls, []);
});

test('reauthenticates and deletes only the confirmed UID, ranking before Auth', async () => {
  const { flow, state, calls } = setup();
  await flow.deleteAccount(consent);
  assert.deepEqual(calls, [['reauth', 'player-1'], ['ranking', 'player-1'], ['account', 'player-1']]);
  assert.equal(state.account, false);
  assert.equal(state.ranking, false);
});

test('cancelled Google reauthentication preserves all data', async () => {
  const { flow, state, calls } = setup({ reauthenticate: async () => { throw Object.assign(new Error(), { code: 'auth/popup-closed-by-user' }); } });
  await assert.rejects(flow.deleteAccount(consent), { code: 'auth/popup-closed-by-user', leaderboardDeleted: false });
  assert.equal(state.account, true);
  assert.equal(state.ranking, true);
  assert.deepEqual(calls, []);
});

test('changing account during reauthentication prevents deletion', async () => {
  const env = setup({ reauthenticate: async () => { env.state.user = { uid: 'another-player' }; } });
  await assert.rejects(env.flow.deleteAccount(consent), { code: 'deletion/account-changed' });
  assert.equal(env.state.ranking, true);
  assert.equal(env.state.account, true);
});

test('Auth deletion waits for server acknowledgement of ranking deletion', async () => {
  let acknowledge;
  const env = setup({ removeLeaderboard: () => new Promise(resolve => { acknowledge = resolve; }) });
  const pending = env.flow.deleteAccount(consent);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(env.state.account, true);
  acknowledge();
  await pending;
  assert.equal(env.state.account, false);
});

test('database denial never deletes Auth', async () => {
  const { flow, state } = setup({ removeLeaderboard: async () => { throw Object.assign(new Error(), { code: 'PERMISSION_DENIED' }); } });
  await assert.rejects(flow.deleteAccount(consent), { code: 'PERMISSION_DENIED', leaderboardDeleted: false });
  assert.equal(state.account, true);
});

test('account change after ranking deletion aborts Auth deletion and reports partial cleanup', async () => {
  const env = setup({ removeLeaderboard: async () => { env.state.user = null; } });
  await assert.rejects(env.flow.deleteAccount(consent), { code: 'deletion/account-changed', leaderboardDeleted: true });
  assert.equal(env.state.account, true);
});

test('reports partial cleanup when Auth fails, and allows retry', async () => {
  let fail = true;
  const env = setup({ removeAccount: async () => {
    if (fail) throw Object.assign(new Error(), { code: 'auth/network-request-failed' });
    env.state.account = false;
  } });
  await assert.rejects(env.flow.deleteAccount(consent), { code: 'auth/network-request-failed', leaderboardDeleted: true });
  assert.equal(env.state.ranking, false);
  assert.equal(env.state.account, true);
  fail = false;
  await env.flow.deleteAccount(consent);
  assert.equal(env.state.account, false);
});

test('concurrent submissions cannot perform a second deletion', async () => {
  let finish;
  const env = setup({ reauthenticate: () => new Promise(resolve => { finish = resolve; }) });
  const pending = env.flow.deleteAccount(consent);
  await assert.rejects(env.flow.deleteAccount(consent), { code: 'deletion/in-progress' });
  finish();
  await pending;
  assert.equal(env.calls.filter(([action]) => action === 'account').length, 1);
});
