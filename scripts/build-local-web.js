import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export async function buildLocalWeb() {
  const directory = path.join(root, 'assets/generated');
  await mkdir(directory, { recursive: true });
  const bundle = await rolldown({ input: path.join(root, 'src/web/local-web-entry.js'), platform: 'browser',
    transform: { define: { 'process.env.NODE_ENV': "'production'" } } });
  try { await bundle.write({ file: path.join(directory, 'local-web.js'), format: 'iife', minify: true }); }
  finally { await bundle.close(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await buildLocalWeb();
