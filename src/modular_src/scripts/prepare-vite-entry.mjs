import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const sourcePath = resolve(import.meta.dirname, '../../formlab_main.html');
const entryPath = resolve(import.meta.dirname, '../index.html');
const html = readFileSync(sourcePath, 'utf8');
const headEnd = html.indexOf('</head>');
const scriptStart = html.indexOf('<script>', headEnd);
const scriptEnd = html.indexOf('</script>', scriptStart);

if (headEnd < 0 || scriptStart < 0 || scriptEnd < 0) {
  throw new Error(`Could not find the app script in ${sourcePath}`);
}

const moduleScript = '<script type="module" src="/src/main.js"></script>';
const entry = html.slice(0, scriptStart) + moduleScript + html.slice(scriptEnd + '</script>'.length);
writeFileSync(entryPath, entry, 'utf8');
