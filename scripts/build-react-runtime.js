import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function buildReactRuntime({ createDirectory = (directory) => mkdir(directory, { recursive: true }),
  createBundle = rolldown } = {}) {
  const directory = path.join(root, 'assets/generated');
  await createDirectory(directory);
  const bundle = await createBundle({
    input: path.join(root, 'scripts/react-runtime-entry.js'),
    platform: 'browser',
    transform: { define: { 'process.env.NODE_ENV': "'production'" } },
  });
  try {
    await bundle.write({ file: path.join(directory, 'react-runtime.js'), format: 'iife', minify: true });
  } finally { await bundle.close(); }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  await buildReactRuntime();
}
