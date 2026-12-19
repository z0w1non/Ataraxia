import { existsSync, mkdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 検証専用のネイティブ境界を、再生成可能なキャッシュに差分コンパイルする。
export function buildWindowsSmokeSupport() {
  if (process.platform !== 'win32' || !process.env.WINDIR) throw new Error('Windows smoke support is unavailable.');
  const sources = ['WindowsSmokeSupport.cs', 'WindowsSmokeSupportMain.cs']
    .map((name) => fileURLToPath(new URL('../fixtures/windows/' + name, import.meta.url)));
  const cache = fileURLToPath(new URL('../../node_modules/.cache/ataraxia-windows-smoke/', import.meta.url));
  const output = path.join(cache, 'WindowsSmokeSupport.exe');
  if (existsSync(output) && sources.every((source) => statSync(source).mtimeMs <= statSync(output).mtimeMs)) return output;
  const compiler = ['Framework64', 'Framework'].map((name) =>
    path.join(process.env.WINDIR, 'Microsoft.NET', name, 'v4.0.30319', 'csc.exe')).find(existsSync);
  if (!compiler) throw new Error('Windows .NET Framework compiler is unavailable.');
  mkdirSync(cache, { recursive: true });
  const result = spawnSync(compiler, ['/nologo', '/target:exe', '/optimize+', '/reference:System.Management.dll', '/out:' + output, ...sources],
    { windowsHide: true, encoding: 'utf8' });
  if (result.status !== 0) throw new Error('Windows smoke support compilation failed: ' + (result.stdout || result.error?.message));
  return output;
}
