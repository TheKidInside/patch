// node tests/serve.mjs   runs the app on this PC only, at http://localhost:8500, without deploying.
// Always open it as "localhost" on the same port: that is what Google sign-in allows, and the
// browser keeps this device's copy of your data per address.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8500;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };

http.createServer((req, res) => {
  let url = req.url.split('?')[0];
  if (url === '/') url = '/index.html';
  const type = types[path.extname(url)];
  // App files sit in the folder itself, the painted crests in crests/. Nothing else, no dot files.
  const file = /^\/(crests\/)?[\w-][\w.-]*$/.test(url) && type ? path.join(app, url) : '';
  if (!file || !fs.existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' });
  res.end(fs.readFileSync(file));
}).listen(PORT, 'localhost', () => console.log(`Patch is at http://localhost:${PORT}  (close this window to stop)`));
