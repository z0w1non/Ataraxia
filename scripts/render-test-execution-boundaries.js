import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

export function renderTestExecutionBoundaries(contract) {
  if (contract?.version !== 1 || !Array.isArray(contract.lanes)) throw new TypeError('実行契約が不正です。');
  return [
    '| コマンド | 副作用の境界 | 実行条件と清掃 |',
    '|---|---|---|',
    ...contract.lanes.map(({ commands, effects, conditions }) =>
      '| ' + commands.map(command => '\u0060' + command + '\u0060').join('、') + ' | ' + effects + ' | ' + conditions + ' |'),
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !['--check', '--write'].includes(args[0])) throw new Error('--check または --write を指定してください。');
  const contract = JSON.parse(await readFile(new URL('../tests-node/contracts/test-execution-boundaries.json', import.meta.url), 'utf8'));
  const file = new URL('../docs/TEST_BOUNDARY_COVERAGE.md', import.meta.url);
  const source = await readFile(file, 'utf8');
  const section = /(^## 実行器の副作用と隔離\r?\n[\s\S]*?)(^\| コマンド \|[^\n]*\r?\n\|---[^\n]*\r?\n(?:\|[^\n]*\n?)+)/mu;
  const match = source.match(section);
  if (!match) throw new Error('表示表が見つかりません。');
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const rendered = renderTestExecutionBoundaries(contract).replaceAll('\n', newline);
  const existing = match[2].replace(/\r?\n$/u, '');
  if (existing !== rendered) {
    if (args[0] === '--check') { process.stderr.write('表示表が実行契約と一致しません。\n'); process.exitCode = 1; }
    else await writeFile(file, source.replace(section, (_, prefix, table) => prefix + rendered + (table.endsWith('\n') ? newline : '')));
  }
}
