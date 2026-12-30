// node tests/ui.mjs            drives the real index.html in headless Edge with a stand-in for Firebase
// node tests/ui.mjs shots      also saves screenshots to tests/.out
// node tests/ui.mjs shots week only the screenshots whose name has "week", and no tests
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.join(here, '..');
const out = path.join(here, '.out');
fs.mkdirSync(out, { recursive: true });
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

let html = fs.readFileSync(path.join(app, 'index.html'), 'utf8')
  .replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/firebase-(app|firestore|auth)\.js/g, '/tests/stub.js')
  .replace('<meta charset="UTF-8">', '<meta charset="UTF-8"><script src="/tests/clock.js"></script>')
  .replace("navigator.serviceWorker.register('sw.js')", 'Promise.resolve()')
  .replace('</body>', '<script type="module" src="/tests/drive.js"></script></body>');

const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(html); }
  const file = path.join(app, url);
  if (!file.startsWith(app) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const mine = [];                 // only this run's own browser profiles are cleared away: another run may be going
const edge = (args) => new Promise((resolve, reject) => execFile(EDGE,
  ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${mine[mine.push(path.join(out, 'profile-' + Math.random().toString(36).slice(2))) - 1]}`, '--virtual-time-budget=150000', ...args],
  { maxBuffer: 20e6, timeout: 90000 }, (e, stdout) => (e ? reject(e) : resolve(stdout))));

let failed = 0;
const runs = [['desk', '1360,1000'], ['phone', '500,900'], ['plan-desk', '1360,1000'], ['plan-phone', '500,900'], ['check-desk', '1360,1000'], ['check-phone', '500,900'], ['check-late', '500,900'], ['week-desk', '1360,1000'], ['week-phone', '500,900'], ['week-late-desk', '1360,1000'], ['week-late-phone', '500,900'], ['row-desk', '1360,1000'], ['row-phone', '500,900'], ['patch-desk', '1360,1000'], ['patch-phone', '500,900']];
const shots = [...['goals', 'three', 'year', 'year-dates', 'cycle', 'block', 'week', 'week-open', 'week-datemore', 'today', 'today-more', 'today-else', 'week-ask', 'setup', 'habits'].map((n) => ['pc-' + n, '1360,1000']), ...['goals', 'three', 'year', 'year-dates', 'cycle', 'block', 'week', 'week-open', 'week-days', 'week-date', 'week-datemore', 'today', 'today-more', 'today-else', 'week-ask', 'week-dateround', 'setup'].map((n) => ['phone-' + n, '500,1300']), ['pc-year-dates-laptop', '1366,650'], ['pc-year-laptop', '1024,700'], ['pc-year-dates-wide', '1920,960'], ['check-home', '500,900'], ['check-ask', '500,900'], ['check-why', '500,900'], ['check-night', '500,900'], ['check-start', '500,900'], ['check-numbers', '500,900'], ['check-ask-pc', '1360,1000'], ['check-line-pc', '1360,1000'], ['week-home', '500,900'], ['week-back', '500,900'], ['week-ahead', '500,1150'], ['week-add', '500,1150'], ['week-done', '500,900'], ['week-tired', '500,900'], ['week-back-pc', '1360,1000'], ['week-reset', '500,900'], ['week-reset-pc', '1360,1000'], ['week-reset-missed', '500,900']];
const only = process.argv[2] === 'shots' ? process.argv[3] || '' : '', some = process.argv[2] === 'shots' ? '' : process.argv[2] || '';     // node tests/ui.mjs patch   only the runs with "patch" in the name
const jobs = (only ? [] : runs.filter(([n]) => n.includes(some))).map(([name, size]) => async () => {
  const dom = await edge([`--window-size=${size}`, '--dump-dom', `${base}?run=${name}`]);
  const m = /<pre id="result">([\s\S]*?)<\/pre>/.exec(dom);
  const text = m ? m[1].replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&') : 'FAIL the driver never finished';
  console.log(`\n[${name}]\n${text}`);
  failed += (text.match(/^FAIL/gm) || []).length;
});
if (process.argv[2] === 'shots') {
  for (const [shot, size] of shots.filter(([n]) => n.includes(only))) jobs.push(() => edge([`--window-size=${size}`, `--screenshot=${path.join(out, shot + '.png')}`, `${base}?shot=${shot}`]));
  for (const shot of ['pc-three', 'pc-year', 'pc-cycle', 'pc-block', 'pc-week'].filter((n) => n.includes(only))) jobs.push(() => edge([`--print-to-pdf=${path.join(out, shot + '.pdf')}`, '--no-pdf-header-footer', '--window-size=1500,1500', `${base}?shot=${shot}`]));
}
// Each job has its own browser profile, so several can run side by side: half the processor's threads, six at most.
await Promise.all(Array.from({ length: Math.max(3, Math.min(6, os.cpus().length >> 1)) }).map(async () => { for (let job; (job = jobs.shift());) await job(); }));
if (process.argv[2] === 'shots') console.log('\nscreenshots in ' + out);
server.close();
for (const d of mine) try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 }); } catch { /* still held by the browser: left behind */ }
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
process.exit(failed ? 1 : 0);
