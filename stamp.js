// Versions every script and stylesheet URL in index.html with one hash of their contents, so a
// browser can never mix cached files from two releases. Run `npm run stamp` after changing any.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const at = (path) => new URL(path, import.meta.url);
export const readPage = () => readFileSync(at('index.html'), 'utf8');

export function stamped(html) {
  const scripts = readdirSync(at('js/')).filter((f) => f.endsWith('.js')).sort().map((f) => `js/${f}`);
  const hash = createHash('sha256');
  for (const f of ['style.css', ...scripts]) hash.update(f).update(readFileSync(at(f), 'utf8').replaceAll('\r\n', '\n'));
  const v = hash.digest('hex').slice(0, 8);
  const imports = Object.fromEntries(scripts.map((f) => [`./${f}`, `./${f}?v=${v}`]));
  return html
    .replace(/(<script type="importmap">)[^<]*/, (_, tag) => tag + JSON.stringify({ imports }))
    .replace(/((?:href|src)="(?:style\.css|js\/main\.js))(?:\?v=\w*)?"/g, `$1?v=${v}"`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) writeFileSync(at('index.html'), stamped(readPage()));
