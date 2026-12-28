import { existsSync, mkdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createNodePathAdapter } from './node-path-adapter.js';

const paths = createNodePathAdapter({ platform: 'win32' }).pathApi;

export function buildWindowsSpeechHelper({ outputPath, windowsDirectory = process.env.WINDIR,
  exists = existsSync, makeDirectory = mkdirSync, stat = statSync, run = spawnSync } = {}) {
  if (process.platform !== 'win32' || !paths.isAbsolute(outputPath ?? '') || !windowsDirectory) {
    throw new TypeError('Windows speech build requires absolute Windows paths.');
  }
  const source = fileURLToPath(new URL('./windows/WindowsSpeech.cs', import.meta.url));
  if (exists(outputPath) && stat(outputPath).mtimeMs >= stat(source).mtimeMs) return outputPath;
  const framework = ['Framework64', 'Framework'].map(name =>
    paths.join(windowsDirectory, 'Microsoft.NET', name, 'v4.0.30319')).find(directory =>
    exists(paths.join(directory, 'csc.exe')) && exists(paths.join(directory, 'WPF', 'System.Speech.dll')));
  if (!framework) throw new Error('Windows speech compiler or assembly is unavailable.');
  makeDirectory(paths.dirname(outputPath), { recursive: true });
  const result = run(paths.join(framework, 'csc.exe'), ['/nologo', '/target:exe', '/optimize+',
    '/reference:' + paths.join(framework, 'WPF', 'System.Speech.dll'),
    '/reference:' + paths.join(framework, 'System.Web.Extensions.dll'), '/out:' + outputPath, source],
  { windowsHide: true, shell: false, encoding: 'utf8' });
  if (result.status !== 0) throw new Error('Windows speech helper compilation failed.');
  return outputPath;
}
