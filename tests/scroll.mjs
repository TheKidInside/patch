// node tests/scroll.mjs   a real mouse wheel over each PC visual must move the page. Needs ui.mjs's stand-ins.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const app = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pp = path.join(app, '../kaya/node_modules/puppeteer-core/');
const main = JSON.parse(fs.readFileSync(path.join(pp, 'package.json'), 'utf8'));
const entry = main.exports?.['.']?.import ?? main.main;
const puppeteer = (await import(pathToFileURL(path.join(pp, typeof entry === 'string' ? entry : entry.default)).href)).default;
let html = fs.readFileSync(path.join(app, 'index.html'), 'utf8')
  .replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/firebase-(app|firestore|auth)\.js/g, '/tests/stub.js')
  .replace('<meta charset="UTF-8">', '<meta charset="UTF-8"><script src="/tests/clock.js"></script>')
  .replace("navigator.serviceWorker.register('sw.js')", 'Promise.resolve()');
const types = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0], file = path.join(app, url);
  if (url === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(html); }
  if (!file.startsWith(app) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
let failed = 0;
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1360, height: 640 });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await new Promise((r) => setTimeout(r, 900));
  const scroller = (t) => (t === 'plan' ? '.t13-planmain' : '#view-t13');
  for (const [tab, target] of [['line', '.t13-map'], ['dial', '.t13-dialbox svg'], ['squares', '.t13-graph'], ['plan', '.pg']]) {
    await page.evaluate((t) => { if (t === 'plan') window.go('plan'); else document.querySelector(`#view-t13 [data-act="tab"][data-tab="${t}"]`).click(); document.getElementById('view-t13').scrollTop = 0; }, tab);
    const at = await page.evaluate((sel, box) => {
      const v = document.querySelector(box), el = v.querySelector(sel), r = el.getBoundingClientRect();
      const x = r.x + r.width / 2, y = Math.min(r.y + r.height / 2, innerHeight - 20);
      return { x, y, over: el.contains(document.elementFromPoint(x, y)), room: v.scrollHeight - v.clientHeight };
    }, target, scroller(tab));
    await page.mouse.move(at.x, at.y);
    await page.mouse.wheel({ deltaY: 200 });
    await new Promise((r) => setTimeout(r, 500));
    const top = await page.evaluate((box) => document.querySelector(box).scrollTop, scroller(tab));
    const ok = at.over && at.room > 0 && top > 0;
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} wheel over ${tab} moves the page (moved ${top}, room ${at.room}, pointer on it ${at.over})`);
  }
} finally { await browser.close(); server.close(); }
process.exit(failed ? 1 : 0);
