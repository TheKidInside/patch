// node tests/early.mjs     Patch opened while sign-in is slow, and updated behind your back: a real browser, the real sw.js, a stand-in for Firebase
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const app = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pp = path.join(app, '../kaya/node_modules/puppeteer-core/'), m = JSON.parse(fs.readFileSync(path.join(pp, 'package.json'), 'utf8')), en = m.exports?.['.']?.import ?? m.main;
const puppeteer = (await import(pathToFileURL(path.join(pp, typeof en === 'string' ? en : en.default)).href)).default;
const FB = /https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/firebase-(app|firestore|auth)\.js/g;
let release = '', asked = [];
const html = () => fs.readFileSync(path.join(app, 'index.html'), 'utf8').replace(FB, '/tests/stub.js').replace('<title>', `<meta name="release" content="${release}"><title>`);
// Sign-in answers when the test says so. The account's cloud copy outlives a reload.
const stub = () => fs.readFileSync(path.join(app, 'tests/stub.js'), 'utf8').replace(/setTimeout\(\(\) => f\(uid \? .*?: null\)\);/, "window.__answer = (id = uid) => f(id ? { uid: id, displayName: 'Test', email: 't@example.com' } : null); if (!location.search.includes('slow')) setTimeout(() => window.__answer());")
  + "\nconst kept = localStorage.getItem('test-cloud'); if (kept) for (const [k, v] of Object.entries(JSON.parse(kept))) db[k] = v;";
const types = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((q, r) => { const url = q.url.split('?')[0]; asked.push(url); let body;
  if (url === '/' || url === '/index.html') body = html(); else if (url === '/tests/stub.js') body = stub();
  else if (url === '/sw.js') body = fs.readFileSync(path.join(app, 'sw.js'), 'utf8').replace("'habits-v", `'habits-${release}v`).replace(/'https:[^']+',?/g, '');
  else try { body = fs.readFileSync(path.join(app, url)); } catch { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(url)] || 'text/html', 'cache-control': 'no-cache' }); r.end(body); });
await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://localhost:${server.address().port}/`.replace('localhost', '127.0.0.1');
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
let bad = 0; const ok = (v, what) => { console.log(`${v ? 'ok  ' : 'FAIL'} ${what}`); if (!v) bad++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const story = async (f) => { const ctx = await browser.createBrowserContext(), p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const js = (g, ...a) => p.evaluate(g, ...a), open = async (x = '') => { await p.goto(base + x, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.patchLoaded, { timeout: 9000 }); await wait(150); };
  const login = () => js(() => getComputedStyle(document.getElementById('loginScreen')).display !== 'none'), keep = () => js(() => localStorage.setItem('test-cloud', JSON.stringify(window.__db)));
  try { await f({ p, js, open, login, keep }); } catch (e) { ok(false, 'stopped: ' + e.message.split('\n')[0]); } ok(!errs.length, 'no script errors ' + errs.join(' | ')); await ctx.close(); };
const jdi = (js) => js(() => { const d = new Date(), k = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); return window.__db['users/test'].logs[k]?.jdi; });

await story(async ({ js, open, login, keep, p }) => {
  await open('?slow'); ok(await login(), 'never signed in here: the sign-in page'); await js(() => window.__answer()); await wait(400); ok(!await login(), 'signed in');
  await js(() => { go('today'); adjJDI(1); }); await wait(1200); await keep();
  await open('?slow'); ok(!await login(), 'next open: no sign-in page while Google is asked'); await js(() => go('today')); ok(/Bible Reading/.test(await js(() => document.body.innerText)), 'and the habits are there');
  await js(() => { adjJDI(1); adjJDI(1); }); await wait(900); ok(await jdi(js) === 1, 'changed before the answer: not sent yet');
  await js(() => { go('t13'); const i = document.createElement('input'); i.id = 'typing'; document.getElementById('view-t13').append(i); i.focus(); });
  await js(() => window.__answer()); await wait(1300); ok(await jdi(js) === 3, 'sent once after it, on top of the cloud copy'); ok(await js(() => document.activeElement?.id === 'typing'), 'what you were typing in is not redrawn'); await keep();
  await open('?slow'); await js(() => { go('today'); adjJDI(1); }); await open('?slow'); await js(() => window.__answer()); await wait(1300); ok(await jdi(js) === 4, 'closed before the answer: still sent, once'); await keep();
  await open('?slow'); await js(() => window.__answer('')); await wait(300); ok(await login(), 'answer is nobody: the sign-in page'); await open('?slow'); ok(await login(), 'and it stays so on the next open');
  await js(() => window.__answer()); await wait(500); await js(() => doSignOut()); await wait(600); ok(await login(), 'signed out'); await open('?slow'); ok(await login(), 'after signing out nothing is shown early');
  await js(() => window.__answer('second')); await wait(700); await js(() => go('today')); await open('?slow'); ok(!await login(), 'another account opens early too'); ok(await js(() => localStorage.getItem('patch-owner') === 'second' && !Object.values(JSON.parse(localStorage.getItem('logs'))).some((l) => l.jdi)), 'with its own data only');
});
await story(async ({ js, open, p }) => {
  release = 'one'; await open(); await js(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller, { timeout: 8000 }); const rel = () => js(() => document.querySelector('meta[name=release]').content);
  asked = []; await open(); await wait(300); const code = asked.filter((u) => u === '/' || /^\/[\w-]+\.(js|css|html)$/.test(u) && u !== '/sw.js'); ok(!code.length, `second open asks for no code (${code.length})`); ok(await rel() === 'one', 'first release on screen');
  release = 'two'; await open(); ok(await rel() === 'one', 'new release out: opens at once on the old one'); await p.waitForFunction(() => /new version/.test(document.getElementById('jtoast')?.innerText || ''), { timeout: 9000 }); ok(true, 'and says so'); await open(); ok(await rel() === 'one', 'page and scripts stay one version until it is taken');
  await p.waitForFunction(() => /new version/.test(document.getElementById('jtoast')?.innerText || ''), { timeout: 9000 }); await Promise.all([p.waitForNavigation({ timeout: 9000 }), js(() => document.querySelector('#jtoast button').click())]); await wait(500); ok(await rel() === 'two', 'Update: the new release');
  release = 'three'; await open(); await p.waitForFunction(() => /new version/.test(document.getElementById('jtoast')?.innerText || ''), { timeout: 9000 }); await p.goto('about:blank'); await wait(700); await open(); ok(await rel() === 'three', 'closed and started again: the new release by itself');
  await p.setOfflineMode(true); await open(); ok(await rel() === 'three', 'opens with no connection');
});
await browser.close(); server.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
