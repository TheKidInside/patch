// node tests/journal-ui.mjs [shots]     the journal's own screens in a real browser, phone and PC, with a stand-in for Firebase
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url';
const app = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(app, 'tests/.out/journal'), shots = process.argv.includes('shots'); fs.mkdirSync(out, { recursive: true });
const pp = path.join(app, '../kaya/node_modules/puppeteer-core/'), m = JSON.parse(fs.readFileSync(path.join(pp, 'package.json'), 'utf8')), en = m.exports?.['.']?.import ?? m.main;
const puppeteer = (await import(pathToFileURL(path.join(pp, typeof en === 'string' ? en : en.default)).href)).default;
const old = process.argv.includes('old13');           // take the 13 weeks from the last commit while they are being rebuilt
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8').replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/firebase-(app|firestore|auth)\.js/g, '/tests/stub.js').replace('<meta charset="UTF-8">', '<meta charset="UTF-8"><script src="/tests/clock.js"></script>').replace("navigator.serviceWorker.register('sw.js')", 'Promise.resolve()');
const types = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
const D = (n) => { const d = new Date(2027, 0, 21 - n, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const oldList = [['A slow walk', 'We took the long way home and nobody hurried.', 1], ['The whole page', 'Read the whole page alone, then asked to do it again.', 2], ['', 'A clean kitchen at nine, and time to sit down.', 3], ['Report', 'The draft went out a day early. A quiet Friday because of it.', 5], ['The bow', 'Carried a plate to the sink and bowed.', 12], ['December', 'Rain all week, games on the floor.', 40]].map(([title, content, n], i) => ({ id: 'j17' + String(1e10 + i), title: title || content.slice(0, 20) + '...', content, date: D(n), timestamp: Date.parse(D(n) + 'T20:15:00'), tag: 'log', customTags: i === 1 ? [{ label: 'Reading', category: 'topics' }] : [] }));
const server = http.createServer((q, r) => { const url = q.url.split('?')[0], file = path.join(app, url);
  if (url === '/') { r.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' }); return r.end(html); }
  let body = null; try { body = old && /^\/thirteen(-core)?\.js$/.test(url) ? execFileSync('git', ['show', 'HEAD:' + url.slice(1)], { cwd: app, maxBuffer: 1e7 }) : fs.readFileSync(file); } catch { if (/^\/(life|tags|row)\.js$/.test(url)) body = 'export const mount=()=>{},show=()=>{},reset=()=>{},openCrest=()=>{};'; }
  if (!body) { r.writeHead(404); return r.end(); }
  if (url === '/tests/clock.js') body = String(body).replace('localStorage.clear()', "if (!location.search.includes('keep')) localStorage.clear()");
  if (url === '/tests/stub.js') body = body + `\nif (!window.__seeded) { window.__seeded = 1; db['users/test'].journal = ${JSON.stringify(oldList)}; }`;
  r.writeHead(200, { 'content-type': types[path.extname(url)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(body); });
await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
let bad = 0; const lines = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function run(name, w, h, story) {
  const ctx = await browser.createBrowserContext(), p = await ctx.newPage(), errs = [], touch = w < 1024;
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (c) => { if (c.type() === 'error' && !/Failed to load resource/.test(c.text())) errs.push(c.text()); });
  await p.setViewport({ width: w, height: h, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 });
  const t = {
    p, ctx, ok: (v, what) => { lines.push(`${v ? 'ok  ' : 'FAIL'} ${name}: ${what}`); if (!v) bad++; }, wait,
    open: async (x = '') => { await p.goto(base + x, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.patchLoaded, { timeout: 8000 }); await wait(500); },
    js: (f, ...a) => p.evaluate(f, ...a), tap: async (s) => { const done = await p.evaluate((s) => { const e = [...document.querySelectorAll('#view-journal ' + s)].find((x) => x.getClientRects().length); e?.click(); return !!e; }, s); if (!done) { bad++; lines.push(`FAIL ${name}: no button ${s}`); } await wait(120); },
    type: async (text) => { await p.focus('#jtext'); await p.keyboard.type(text); await wait(120); }, text: () => p.evaluate(() => document.getElementById('view-journal').innerText),
    pic: async (n) => { if (shots) { await wait(450); await p.screenshot({ path: path.join(out, `${name}-${n}.png`) }); } },
    entries: () => p.evaluate(() => Object.entries(window.__db).filter(([k]) => /users\/test\/journal\//.test(k)).map(([k, v]) => ({ key: k, ...v, at: 0 }))),
  };
  try { await story(t); } catch (e) { bad++; lines.push(`FAIL ${name}: stopped: ${e.message.split('\n')[0]}`); await p.screenshot({ path: path.join(out, name + '-stopped.png') }).catch(() => {}); }
  for (const e of new Set(errs)) { bad++; lines.push(`FAIL ${name}: script error ${e.slice(0, 300)}`); }
  await ctx.close();
}
const day = '2027-01-21';
const basics = async (t) => {
  await t.open(); await t.js(() => go('journal')); await wait(700);
  t.ok(/The whole page/.test(await t.text()), 'old entries are shown'); t.ok((await t.entries()).length === 6, 'and copied to the account, once each'); await t.pic('list');
  t.ok(await t.js(() => window.__db['users/test'].journal.length === 6), 'the old list is untouched');
  t.ok(await t.js(() => !window.__db['users/test'].logs['2027-01-19']?.habits?.['h-journal']), 'copying ticks no habit');
  await t.tap('[data-j="new"]'); await t.type('Thank you for a quiet morning'); await t.pic('compose');
  t.ok(await t.js(() => !!document.querySelector('[data-j="ckind"][data-v="gratitude"]')), 'offers Gratitude'); await t.tap('.of [data-j="ckind"][data-v="gratitude"]');
  await t.tap('[data-j="flipgrid"]'); await t.pic('crests'); await t.tap('.gg [data-j="addc"]'); await t.tap('[data-j="save"]'); await wait(900);
  const E = (await t.entries()).find((e) => /quiet morning/.test(e.text)); t.ok(E && E.k === 'gratitude' && E.date === day && E.crests.length === 1, 'saved with kind, date and crest');
  t.ok(await t.js((d) => window.__db['users/test'].logs[d]?.habits['h-journal'] === 'full', day), 'Journal ticked itself'); await t.pic('saved');
  await t.js((id) => document.querySelector(`#view-journal [data-j="open"][data-v="${id}"]`).click(), E.id); await t.pic('read'); t.ok(/quiet morning/.test(await t.text()), 'opens to read');
};
await Promise.all([
  run('phone', 390, 844, async (t) => {
    await basics(t); await t.tap('.psh [data-j="menu"]'); await t.pic('menu'); await t.tap('.menu [data-j="drop"]'); await wait(900);
    t.ok(await t.js((d) => !window.__db['users/test'].logs[d]?.habits['h-journal'], day), 'deleting the only entry of the day takes the tick back');
    await t.js(() => document.querySelector('#jtoast button').click()); await wait(900); t.ok(await t.js((d) => window.__db['users/test'].logs[d]?.habits['h-journal'] === 'full', day), 'undo brings both back');
    await t.tap('[data-j="cal"]'); await t.pic('cal'); await t.tap('[data-j="cal"]'); await t.tap('[data-j="filt"]'); await t.pic('filter'); await t.tap('[data-j="select"]'); await t.tap('.en'); await t.pic('choose'); await t.tap('[data-j="selend"]');
    await t.tap('[data-j="find"]'); await t.p.keyboard.type('sink'); await wait(200); t.ok(/The bow/.test(await t.text()) && !/slow walk/.test(await t.js(() => document.querySelector('.scr').innerText)), 'search finds by a word'); await t.pic('search');
    await t.js(() => openMore()); await t.pic('more'); await t.js(() => closeMore());
    const bar = await t.js(() => { const a = document.querySelector('.bottom-nav').getBoundingClientRect(), b = document.querySelector('.add').getBoundingClientRect(); return a.right <= b.left && b.right <= innerWidth; }); t.ok(bar, 'the bar and the + do not overlap');
  }),
  run('small', 320, 568, async (t) => { await t.open(); await t.js(() => go('journal')); await wait(500); await t.pic('list'); await t.tap('[data-j="new"]'); await t.type('Thank you Lord for yesterday'); await t.pic('compose'); await t.tap('[data-j="shut"]'); t.ok(/Draft/.test(await t.text()), 'closing keeps a draft'); await t.open('?keep'); await t.js(() => go('journal')); await wait(300); t.ok(/Draft/.test(await t.text()), 'still there after a reload'); }),
  run('pc', 1440, 900, async (t) => { await basics(t); await t.tap('.srow[data-v="memory"]'); await t.pic('kind'); await t.tap('.srow[data-v="all"]'); await t.tap('[data-j="select"]'); await t.pic('choose'); }),
  run('tablet', 820, 1180, async (t) => { await t.open(); await t.js(() => go('journal')); await wait(500); await t.pic('list'); }),
  run('laptop', 1100, 760, async (t) => { await t.open(); await t.js(() => go('journal')); await wait(500); await t.pic('list'); await t.tap('[data-j="new"]'); await t.type('Hello'); await t.pic('compose'); }),
  run('backup', 390, 844, async (t) => {
    await t.open(); await t.js(() => { window.__said = []; window.alert = (x) => window.__said.push(x); window.__save = () => new Promise((r) => { const was = URL.createObjectURL; URL.createObjectURL = (b) => { URL.createObjectURL = was; b.text().then(r); return was(b); }; exportBackup(); }); }); await t.js(() => go('journal')); await wait(500);
    const file = await t.js(() => window.__save()), J = JSON.parse(file); t.ok(J.version === 2 && Object.keys(J.cards.journal).length === 6 && !J.journal, 'the backup holds every entry');
    await t.tap('[data-j="new"]'); await t.type('Written after the backup'); await t.tap('[data-j="save"]'); await wait(900);
    const back = (text) => t.js((text) => importBackup({ target: { files: [new File([text], 'b.json')], value: '' } }), text);
    await back(file); await wait(1500); t.ok(!/after the backup/.test(await t.text()) && /slow walk/.test(await t.text()), 'restoring brings that moment back'); t.ok((await t.entries()).filter((e) => !e.gone).length === 6, 'in the account too');
    await back(JSON.stringify({ version: 1, habits: J.habits, logs: J.logs, journal: [{ id: 'j1700000000001', title: 'From an old file', content: 'Kept since 2023', date: '2023-11-14', timestamp: 1700000000001 }] })); await wait(1500);
    t.ok(/Kept since 2023/.test(await t.text()) && (await t.entries()).filter((e) => !e.gone).length === 1, 'a backup from before the new journal works'); t.ok((await t.js(() => window.__said)).every((x) => /successfully/.test(x)), 'and says so');
    await t.js(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 2000; const x = c.getContext('2d'); for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${Math.random() * 360} 60% 60%)`; x.fillRect(Math.random() * 3000, Math.random() * 2000, 90, 90); } return new Promise((r) => c.toBlob((b) => { window.__pic = new File([b], 'p.png'); r(); })); });
    await t.tap('[data-j="new"]'); await t.js(() => { const i = document.querySelector('input[data-i="photo"]'), d = new DataTransfer(); d.items.add(window.__pic); i.files = d.files; i.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(2500); await t.pic('photo'); await t.tap('[data-j="save"]'); await wait(1200); await t.pic('photolist');
    const ph = await t.js(() => Object.entries(window.__db).filter(([k]) => /\/photos\//.test(k)).map(([, v]) => v.d.length)); t.ok(ph.length === 1 && ph[0] < 350000, 'a big photo is made small and sent apart');
    for (const v of ['today', 'settings', 'workout', 'history', 't13']) { await t.js((v) => go(v), v); await wait(250); await t.pic('page-' + v); }
    await t.js(() => { go('today'); document.querySelector('.today-scroll').scrollTop = 1e5; }); await t.pic('page-today-end'); await t.js(() => { go('settings'); document.querySelector('.settings-scroll').scrollTop = 1e5; }); await t.pic('page-settings-end'); await t.js(() => { go('workout'); document.querySelector('.workout-scroll').scrollTop = 1e5; }); await t.pic('page-workout-end');
  }),
  ...[['life-phone', 390, 844], ['life-pc', 1440, 900]].map(([n, w, h]) => run(n, w, h, async (t) => { await t.open(); await t.js(() => go('life')); await wait(700); await t.pic('wall'); t.ok(await t.js(() => document.getElementById('view-life').innerText.length > 40), 'My life is drawn');
    const id = await t.js(() => { const b = [...document.querySelectorAll('#view-life button')].find((x) => /Homeschool/i.test(x.innerText + x.ariaLabel)); b?.click(); return !!b; }); t.ok(id, 'a crest opens'); await wait(500); await t.pic('crest'); })),
  run('plan', 1440, 900, async (t) => {
    await t.open(); await t.js(() => go('plan')); await wait(500);
    await t.js(() => { document.querySelector('[data-act="dateadd"]').click(); const q = (s) => document.querySelector('.dt ' + s), set = (n, v) => { const e = q(`[name="${n}"]`); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }; set('title', 'School play'); set('date', '2027-02-03'); q('[data-l="more"]').click(); q('[data-l="wear"][data-v="kids"]').click(); q('[data-l="done"]').click(); }); await wait(1200);
    const g = await t.js(() => ({ tag: Object.entries(window.__db).filter(([k]) => /\/tags\//.test(k)).map(([, v]) => v.crests), duty: JSON.stringify(window.__db['users/test/thirteen/state'] || '').includes('School play') })); t.ok(g.duty && g.tag.length === 1 && g.tag[0].join() === 'kids', 'a calendar entry gets its crest where it is made');
    await t.js(() => go('life')); await wait(500); t.ok(/School play/.test(await t.js(() => document.getElementById('view-life').innerText)), 'and shows on that crest');
  }),
  run('offline', 390, 844, async (t) => {
    await t.open(); await t.js(() => go('journal')); await wait(500); await t.js(() => { window.__offline = true; });
    await t.tap('[data-j="new"]'); await t.type('Written on a plane'); await t.tap('[data-j="save"]'); await wait(900); t.ok(/Written on a plane/.test(await t.text()) && !(await t.entries()).some((e) => /plane/.test(e.text)), 'shown here, not yet in the account');
    await t.js(() => window.__online()); await wait(1200); t.ok((await t.entries()).some((e) => /plane/.test(e.text)), 'sent when the connection is back');
    await t.js(() => window.__remote('users/test/journal/other1', { date: '2027-01-17', k: 'memory', title: '', text: 'From the other phone', crests: [], t: 1 })); await wait(900);
    t.ok(/other phone/.test(await t.text()), 'an entry from another device appears'); t.ok(await t.js(() => window.__db['users/test'].logs['2027-01-17']?.habits?.['h-journal'] === 'full'), 'and its lost tick is put back');
    await t.js(() => window.__remote('users/test/journal/other1', { date: '2027-01-17', k: 'memory', title: '', text: 'From the other phone', crests: [], t: 1, gone: true })); await wait(300); t.ok(!/other phone/.test(await t.text()), 'deleted there, gone here');
    await t.js(() => window.__signIn('second')); await wait(900); t.ok(!/plane|slow walk/.test(await t.text()), 'another account sees none of it');
    await t.js(() => window.__signIn('test')); await wait(1200); t.ok(/plane/.test(await t.text()) && (await t.entries()).filter((e) => !e.gone).length === 7, 'and back again: all of it, nothing deleted');
  }),
]);
await browser.close(); server.close(); console.log(lines.join('\n')); console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
