import { existsSync, mkdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createNodePathAdapter } from './node-path-adapter.js';
import { fileURLToPath } from 'node:url';

const path = createNodePathAdapter({ platform: 'win32' }).pathApi;

export function buildWindowsHiddenConsoleLauncher({ outputPath, windowsDirectory = process.env.WINDIR,
  exists = existsSync, makeDirectory = mkdirSync, stat = statSync, run = spawnSync } = {}) {
  if (process.platform !== 'win32' || !path.isAbsolute(outputPath ?? '') || !windowsDirectory) {
    throw new TypeError('Windows launcher build requires absolute output and Windows paths.');
  }
  const source = fileURLToPath(new URL('./windows/HiddenConsoleLauncher.cs', import.meta.url));
  if (exists(outputPath) && stat(outputPath).mtimeMs >= stat(source).mtimeMs) return outputPath;
  const compiler = ['Framework64', 'Framework'].map((framework) =>
    path.join(windowsDirectory, 'Microsoft.NET', framework, 'v4.0.30319', 'csc.exe')).find(exists);
  if (!compiler) throw new Error('The Windows .NET Framework C# compiler is unavailable.');
  makeDirectory(path.dirname(outputPath), { recursive: true });
  const result = run(compiler, ['/nologo', '/target:winexe', '/optimize+', '/out:' + outputPath, source],
    { windowsHide: true, shell: false, encoding: 'utf8' });
  if (result.status !== 0) throw new Error('Windows hidden-console launcher compilation failed.');
  return outputPath;
}
