// node tests/rules.mjs   firestore.rules in Google's own emulator, on this computer only (needs Java and the emulator firebase-tools keeps in its cache)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), store = path.join(os.homedir(), '.cache/firebase/emulators');
const jar = fs.existsSync(store) && fs.readdirSync(store).filter((f) => /^cloud-firestore-emulator.*\.jar$/.test(f)).sort().pop();
if (!jar) { console.log('SKIPPED: no Firestore emulator on this computer'); process.exit(0); }
const port = 18000 + Math.floor(Math.random() * 2000), em = spawn('java', ['-jar', path.join(store, jar), '--host', '127.0.0.1', '--port', String(port), '--rules', path.join(root, 'firestore.rules')], { stdio: 'pipe' });
let log = ''; em.stdout.on('data', (d) => { log += d; }); em.stderr.on('data', (d) => { log += d; });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), P = 'demo-patch', DB = `projects/${P}/databases/(default)`, base = `http://127.0.0.1:${port}/v1/${DB}/documents`;
const head = (uid) => ({ 'content-type': 'application/json', ...(uid ? { authorization: `Bearer ${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: uid, user_id: uid, aud: P, iss: 'https://securetoken.google.com/' + P, iat: 1, exp: 4e9 })}.` } : {}) });
const val = (v) => (typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : { arrayValue: { values: v.map(val) } });
const write = async (uid, p, data, at = true) => { const w = { update: { name: `${DB}/documents/${p}`, fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, val(v)])) }, ...(at ? { updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] } : {}) }; return (await fetch(base + ':commit', { method: 'POST', headers: head(uid), body: JSON.stringify({ writes: [w] }) })).status; };
const read = async (uid, p) => (await fetch(`${base}/${p}`, { headers: head(uid) })).status, del = async (uid, p) => (await fetch(`${base}/${p}`, { method: 'DELETE', headers: head(uid) })).status;
let bad = 0; const is = (name, got, want) => { const ok = want === 'yes' ? got === 200 || got === 404 : got === 403; if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' -> ' + got}`); };
try {
  let up = false; for (let i = 0; i < 80 && !up; i++) { try { await fetch(`http://127.0.0.1:${port}/`); up = true; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  if (!up) throw new Error('emulator did not start\n' + log);
  for (const c of ['journal', 'crests', 'goals', 'visions', 'decisions', 'tags', 'ratings']) {
    is(c + ': own record is written', await write('ann', `users/ann/${c}/x1`, { id: 'x1', u: 5, t: 'words' }), 'yes'); is(c + ': own records are read', await read('ann', `users/ann/${c}`), 'yes');
    is(c + ': marked deleted', await write('ann', `users/ann/${c}/x1`, { id: 'x1', u: 6, gone: true }), 'yes');
    is(c + ': not by another account', await write('bob', `users/ann/${c}/x1`, { id: 'x1', u: 7 }), 'no'); is(c + ': not read by another account', await read('bob', `users/ann/${c}/x1`), 'no'); is(c + ': not signed out', await read('', `users/ann/${c}/x1`), 'no');
    is(c + ': never removed for real', await del('ann', `users/ann/${c}/x1`), 'no');
  }
  is('a record under another name', await write('ann', 'users/ann/goals/x1', { id: 'x2', u: 5 }), 'no'); is('no server time', await write('ann', 'users/ann/goals/x1', { id: 'x1', u: 5 }, false), 'no'); is('no change time', await write('ann', 'users/ann/goals/x1', { id: 'x1' }), 'no');
  const pic = 'data:image/jpeg;base64,' + 'A'.repeat(341000); is('a photo', await write('ann', 'users/ann/photos/p1', { id: 'p1', u: 5, d: pic }), 'yes'); is('a photo that is too big', await write('ann', 'users/ann/photos/p2', { id: 'p2', u: 5, d: pic + 'A'.repeat(70000) }), 'no'); is('not a picture', await write('ann', 'users/ann/photos/p3', { id: 'p3', u: 5, d: 'hello' }), 'no'); is('another account’s photo', await read('bob', 'users/ann/photos/p1'), 'no');
  is('the habit record', await write('ann', 'users/ann', { lastUpdated: 1 }, false), 'yes'); is('the 13-week record', await write('ann', 'users/ann/thirteen/state', { v: 1 }, false), 'yes'); is('the 13-week record, another account', await write('bob', 'users/ann/thirteen/state', { v: 1 }, false), 'no'); is('a collection nobody planned', await write('ann', 'users/ann/other/x', { id: 'x', u: 1 }), 'no');
} catch (e) { bad++; console.log('FAIL', e.message); } finally { em.kill(); }
console.log(bad ? `${bad} FAILED` : 'rules: all passed'); process.exit(bad ? 1 : 0);
