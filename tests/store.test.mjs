import test from 'node:test'; import assert from 'node:assert/strict';
import { makeDevice, use } from './browser.mjs';
import { fromOld } from '../journal-core.js';
console.warn = () => {};
const fs = await import('./stub.js'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, what) => { for (let i = 0; i < 400; i++) { if (await f()) return; await sleep(10); } assert.fail('never: ' + what); };
let n = 0; const tab = () => import('../store.js?tab' + ++n);                  // each one is its own window of the app
const cloud = window.__db, old = (id, x = {}) => ({ id, timestamp: 1e12 + +id.slice(1), date: '2027-01-02', prompt: '', tag: null, title: 'A title', content: 'Words of ' + id, customTags: [], ...x });
const go = (t, uid) => t.connectStore({ db: {}, uid, fs }), ids = (t) => t.store.cards.list('journal').map((e) => e.id).sort().join();
const clean = () => { window.__offline = false; window.__denyCards = false; for (const k of Object.keys(cloud)) delete cloud[k]; const d = makeDevice(); use(d); return d; };

test('two accounts on one device never see each other, not even when switched halfway', async () => {
  clean(); const t = await tab(); await go(t, 'ann'); t.store.cards.put('journal', 'a1', { text: 'ann' }); await t.store.cards.sent();
  const p = go(t, 'bob'); assert.equal(ids(t), '', 'nothing of the first account while the second opens'); await p; assert.equal(ids(t), ''); t.store.cards.put('journal', 'b1', { text: 'bob' }); await t.store.cards.sent();
  go(t, 'ann'); await go(t, 'bob'); await until(() => ids(t) === 'b1', 'bob again'); await sleep(60);
  assert.equal(t.store.uid, 'bob'); assert.equal(ids(t), 'b1'); assert.ok(cloud['users/ann/journal/a1'] && !cloud['users/bob/journal/a1'] && !cloud['users/ann/journal/b1']);
  window.__remote('users/ann/journal/a2', { text: 'from her phone' }); await sleep(30); assert.equal(ids(t), 'b1'); t.closeStore(); assert.equal(ids(t), '');
});
test('signed out with something unsent, another account in between: it goes up when the first comes back', async () => {
  clean(); const t = await tab(); await go(t, 'ann'); window.__offline = true; await t.store.cards.put('journal', 'a1', { text: 'offline' }); t.closeStore();
  window.__offline = false; await go(t, 'bob'); await sleep(50); assert.ok(!Object.keys(cloud).some((k) => k.endsWith('/a1'))); t.closeStore();
  await go(t, 'ann'); await until(() => cloud['users/ann/journal/a1'], 'sent'); t.closeStore();
});
test('started offline: everything is there at once, new work waits, and goes up when the connection is back', async () => {
  clean(); cloud['users/ann/journal/c1'] = { id: 'c1', text: 'cloud', u: 5, at: fs.Timestamp.now() }; let t = await tab(); await go(t, 'ann'); await until(() => ids(t) === 'c1', 'read'); t.closeStore();
  window.__offline = true; t = await tab(); await t.openStore('ann'); assert.equal(ids(t), 'c1', 'before sign-in has answered');
  await go(t, 'ann'); await t.store.cards.put('journal', 'n1', { text: 'new' }); await t.store.cards.push(); assert.match(t.store.note, /Not syncing \(unavailable\)/); assert.equal(t.store.cards.waiting(), 1);
  window.__remote('users/ann/journal/c2', { text: 'phone' });
  t.closeStore(); t = await tab(); await t.openStore('ann'); assert.ok(ids(t).includes('n1')); await go(t, 'ann'); await sleep(20);
  window.__online(); t.pushStore(); await until(() => cloud['users/ann/journal/n1'] && ids(t) === 'c1,c2,n1', 'both sides'); await until(() => t.store.note === '', 'the note goes away'); assert.equal(t.store.cards.waiting(), 0); t.closeStore();
});
test('a second window shows what the first one wrote, at once, and neither writes over the other', async () => {
  clean(); const a = await tab(), b = await tab(); let drawn = 0; b.store.on(() => drawn++); window.__offline = true; await go(a, 'ann'); await go(b, 'ann'); drawn = 0;
  await a.store.cards.put('journal', '1', { text: 'one' }); await until(() => ids(b) === '1' && drawn, 'told'); await b.store.cards.put('journal', '1', { star: true }); await until(() => a.store.cards.get('journal', '1').star, 'told back');
  await a.store.cards.put('journal', '1', { gone: true }); await until(() => ids(b) === '', 'deleted there too');
  window.__online(); a.pushStore(); b.pushStore(); await until(() => cloud['users/ann/journal/1']?.gone, 'sent'); assert.equal(cloud['users/ann/journal/1'].star, true); a.closeStore(); b.closeStore();
});
test('the old journal is copied once, with what this device never sent; the old list is not touched', async () => {
  const d = clean(), list = [old('j1'), old('j2'), old('j3')], mine = [old('j9'), old('j1', { content: 'edited offline' }), list[2]], before = JSON.stringify(list);
  localStorage.setItem('patch-sync-ann', JSON.stringify({ base: { habits: [], logs: {}, journal: list }, dirty: true })); localStorage.setItem('journal', JSON.stringify(mine));
  let t = await tab(); window.__offline = true; await t.openStore('ann'); t.keepUnsent('ann'); assert.equal(t.oldHere().length, 3); assert.ok(t.oldHere().every((e) => e.ro === 'old'), 'offline they can be read');
  await go(t, 'ann'); await t.oldArrived(list); assert.equal(ids(t), '', 'not before the account has said what is in the new journal'); t.closeStore();
  localStorage.removeItem('patch-sync-ann'); t = await tab(); await t.openStore('ann'); t.keepUnsent('ann');                                            // the new version has rewritten the old record since
  window.__offline = false; await go(t, 'ann'); await until(() => t.store.cards.heard('journal'), 'heard'); await t.oldArrived(list);
  assert.equal(ids(t), 'j1,j3,j9'); assert.equal(t.store.cards.get('journal', 'j1').text, 'edited offline'); assert.ok(t.store.moved); assert.ok(d.ls.has('patch-jmoved-ann') && !d.ls.has('patch-jleft-ann')); assert.equal(JSON.stringify(list), before); assert.deepEqual(t.oldHere(), []);
  await t.store.cards.sent(); assert.equal(cloud['users/ann/journal/j2'].gone, true);
  const w = window.__writes.length; await t.oldArrived(list); await t.oldArrived([...list, old('j4')]); assert.equal(ids(t), 'j1,j3,j4,j9', 'an old window added one'); await t.store.cards.sent(); assert.equal(window.__writes.length, w + 1);
  t.closeStore(); t = await tab(); await t.openStore('ann'); assert.ok(t.store.moved); t.keepUnsent('ann'); assert.ok(!d.ls.has('patch-jleft-ann')); t.closeStore();
});
test('no room to keep the unsent entries apart: they are held, and still copied', async () => {
  const d = clean(); localStorage.setItem('journal', JSON.stringify([old('j5')])); d.room = 40; const t = await tab(); await t.openStore('ann'); t.keepUnsent('ann'); assert.ok(!d.ls.has('patch-jleft-ann'));
  await go(t, 'ann'); await until(() => t.store.cards.heard('journal'), 'heard'); await t.oldArrived([]); assert.equal(ids(t), 'j5'); t.closeStore();
});
test('a brand new account: nothing to copy, and it says so', async () => { clean(); const t = await tab(); await go(t, 'new'); t.keepUnsent('new'); await until(() => t.store.cards.heard('journal'), 'heard'); await t.oldArrived(undefined); assert.ok(t.store.moved); assert.equal(ids(t), ''); t.closeStore(); });
test('no database on this device: it works, and calls the move done only when the account has it', async () => {
  const d = clean(); d.idb = false; const t = await tab(), list = [old('j1')]; await go(t, 'ann'); await until(() => t.store.cards.heard('journal'), 'heard'); assert.equal(t.store.durable, false);
  window.__denyCards = true; let done = false; t.oldArrived(list).then(() => { done = true; }); await sleep(80); assert.ok(!d.ls.has('patch-jmoved-ann')); assert.match(t.store.note, /permission-denied/);
  window.__denyCards = false; await until(() => done, 'settled'); await t.store.cards.push(); await t.oldArrived(list); assert.ok(cloud['users/ann/journal/j1']); assert.ok(d.ls.has('patch-jmoved-ann')); t.closeStore();
});
test('a photo taken offline waits, survives closing, goes up once, and another device fetches it', async () => {
  clean(); const pic = 'data:image/jpeg;base64,AAAA'; let t = await tab(); window.__offline = true; await go(t, 'ann'); await t.putPhoto('p1', pic); assert.equal(await t.photosWaiting(), 1); await sleep(30); t.closeStore();
  t = await tab(); await t.openStore('ann'); assert.equal(await t.getPhoto('p1'), pic); window.__offline = false; await go(t, 'ann'); await until(async () => !(await t.photosWaiting()), 'sent'); assert.equal(cloud['users/ann/photos/p1'].d, pic);
  const w = window.__writes.length; t.pushStore(); await sleep(40); assert.equal(window.__writes.length, w); t.closeStore();
  use(makeDevice()); t = await tab(); await go(t, 'ann'); assert.equal(await t.getPhoto('p1'), pic); assert.equal(await t.getPhoto('nope'), ''); t.closeStore();
  t = await tab(); await go(t, 'bob'); assert.equal(await t.getPhoto('p1'), '', 'not for another account'); t.closeStore();
});
test('one photo the account refuses does not hold back the others for ever', async () => {
  clean(); const t = await tab(); await go(t, 'ann'); window.__denyCards = true; await t.putPhoto('p1', 'data:image/jpeg;base64,A'); await sleep(30); assert.equal(await t.photosWaiting(), 1); window.__denyCards = false; t.pushStore(); await until(async () => !(await t.photosWaiting()), 'sent later'); t.closeStore();
});
test('a late device puts its old offline changes in once, never again over something newer', async () => {
  const d = clean(), was = [old('j1'), old('j2')], list = [{ ...old('j1'), exported: true }, old('j2')];                 // another device changed its old copy, the time is the same
  cloud['users/ann/journal/j1'] = { ...fromOld(old('j1')), at: fs.Timestamp.now() }; cloud['users/ann/journal/j2'] = { ...fromOld(old('j2')), at: fs.Timestamp.now() };
  localStorage.setItem('patch-sync-ann', JSON.stringify({ base: { habits: [], logs: {}, journal: was }, dirty: true })); localStorage.setItem('journal', JSON.stringify([old('j1', { content: 'offline edit' })]));
  const t = await tab(); t.keepUnsent('ann'); await go(t, 'ann'); await until(() => t.store.cards.heard('journal'), 'heard'); await t.oldArrived(list); await until(() => t.store.cards.get('journal', 'j1')?.text === 'offline edit', 'its own edit went in');
  assert.ok(t.store.moved); assert.equal(localStorage.getItem('patch-jleft-ann'), null);
  await t.store.cards.put('journal', 'j1', { text: 'much later' }); await t.store.cards.put('journal', 'j2', { gone: undefined });
  await t.oldArrived(list); t.keepUnsent('ann'); await t.oldArrived(list); assert.equal(t.store.cards.get('journal', 'j1').text, 'much later'); assert.ok(t.store.cards.get('journal', 'j2')); t.closeStore();
});
