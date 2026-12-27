import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8'), sw = read('sw.js'), html = read('index.html');
const kept = new Function('self', 'caches', sw + '\nreturn { ASSETS, PICTURES, OUTSIDE };')({ addEventListener() {} }, {}), all = new Set([...kept.ASSETS, ...kept.PICTURES].map((a) => a.replace('./', '')));
const uses = (f, s) => [...s.matchAll(/(?:from|import)\s*\(?\s*['"]\.\/([\w.-]+\.js)['"]/g), ...s.matchAll(/@import\s+(?:url\()?['"]?\.?\/?([\w./-]+\.css)/g)].map((m) => [f, m[1]]);

test('every script and style the app uses works offline', () => {
  const need = [...uses('index.html', html), ...[...html.matchAll(/<(?:link|script)[^>]+(?:href|src)="(?!https?:)([^"#]+\.(?:js|css|json))"/g)].map((m) => ['index.html', m[1].replace('./', '')])];
  for (const [f] of [...all].filter((a) => /\.(js|css)$/.test(a) && fs.existsSync(path.join(root, a))).map((a) => [a])) need.push(...uses(f, read(f)));
  assert.ok(need.length > 8); assert.deepEqual(need.filter(([, a]) => !all.has(a)).map((x) => x.join(' uses ')), []);
});
test('everything kept for offline is there', () => { assert.deepEqual([...all].filter((a) => !fs.existsSync(path.join(root, a))), []); });
test('nothing is kept that no page uses', () => {
  const src = [html, ...[...all].filter((a) => /\.js$/.test(a) && fs.existsSync(path.join(root, a))).map(read)].join('\n');
  assert.deepEqual([...all].filter((a) => /\.(js|css)$/.test(a) && !src.includes(a)), []);
});
test('every crest picture is kept, and no other', () => { assert.deepEqual(kept.PICTURES.map((p) => p.slice(9)).sort(), fs.readdirSync(path.join(root, 'crests')).sort()); });
test('scripts from other addresses are kept in the version the page asks for', () => { const need = [...html.matchAll(/["'](https:\/\/(?:www\.gstatic|cdnjs|cdn\.)[^"']+\.js)["']/g)].map((m) => m[1]); assert.deepEqual(need.filter((u) => !kept.OUTSIDE.includes(u)), []); });
test('the build number was renewed after the last change (node tests/stamp.mjs)', async () => { const { stamp } = await import('./stamp.mjs'); assert.equal(/const BUILD = '(\w*)'/.exec(sw)[1], stamp()); });
