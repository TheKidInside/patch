// node tests/stamp.mjs   writes the BUILD of sw.js from the files it keeps. Run it last, before a release.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), file = path.join(root, 'sw.js');
// Line endings differ between a checkout and a release: they do not count.
export function stamp() {
  const sw = fs.readFileSync(file, 'utf8'), { ASSETS, PICTURES } = new Function('self', 'caches', sw + '\nreturn { ASSETS, PICTURES };')({ addEventListener() {} }, {}), h = crypto.createHash('sha256');
  for (const a of ASSETS) h.update(a).update(fs.readFileSync(path.join(root, a), 'utf8').replace(/\r\n/g, '\n'));
  for (const a of PICTURES) h.update(a).update(fs.readFileSync(path.join(root, a)));
  return h.digest('hex').slice(0, 10);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/const BUILD = '\w*'/, `const BUILD = '${stamp()}'`)); console.log('BUILD ' + stamp()); }
