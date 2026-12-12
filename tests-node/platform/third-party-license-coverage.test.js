import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function parseNoticeRows(markdown) {
  return new Map(markdown.split(/\r?\n/u)
    .filter((line) => line.startsWith('| `'))
    .map((line) => {
      const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
      const name = cells[0].match(/^`([^`]+)`$/u)?.[1];
      const version = cells[1];
      const license = cells[2];
      const licensePath = cells.at(-1).match(/\]\(([^)]+)\)/u)?.[1];
      return [name, { version, license, licensePath }];
    }));
}

test('第三者通知表にロックされた全本番依存と配布ライセンス本文が含まれる', async () => {
  const [lockText, notices] = await Promise.all([
    readFile(path.join(root, 'package-lock.json'), 'utf8'),
    readFile(path.join(root, 'docs/THIRD_PARTY_NOTICES.md'), 'utf8'),
  ]);
  const lock = JSON.parse(lockText);
  const rows = parseNoticeRows(notices);
  const runtimePackages = Object.entries(lock.packages)
    .filter(([name, metadata]) => name.startsWith('node_modules/') && metadata.dev !== true && metadata.optional !== true)
    .map(([name, metadata]) => ({ name: name.slice('node_modules/'.length), ...metadata }));

  assert.ok(runtimePackages.length > 0, 'ロックファイルから本番依存を特定してください');
  for (const dependency of runtimePackages) {
    const row = rows.get(dependency.name);
    assert.ok(row, `通知表に ${dependency.name} を追加してください`);
    assert.equal(row.version, dependency.version, `${dependency.name} の版をロックファイルと一致させてください`);
    assert.equal(row.license, dependency.license, `${dependency.name} のSPDX表記をロックファイルと一致させてください`);
    assert.ok(row.licensePath, `${dependency.name} のライセンス本文へのリンクを記載してください`);
    const licensePath = path.resolve(root, 'docs', row.licensePath);
    assert.ok(licensePath.startsWith(`${root}${path.sep}`), `${dependency.name} のライセンス参照をリポジトリ内に限定してください`);
    const licenseText = await readFile(licensePath, 'utf8');
    assert.ok(licenseText.trim().length > 0, `${dependency.name} のライセンス本文を収録してください`);
    if (dependency.license === 'MIT') {
      assert.match(licenseText, /Permission is hereby granted/u, `${dependency.name} のMIT許諾文を保持してください`);
      assert.match(licenseText, /THE SOFTWARE IS PROVIDED "AS IS"/u, `${dependency.name} のMIT免責文を保持してください`);
    }
    if (dependency.license === 'Apache-2.0') {
      assert.match(licenseText, /Apache License[\s\S]*Version 2\.0/u, `${dependency.name} のApache-2.0本文を保持してください`);
    }
  }
});

test('通知表はElectron/Chromium/同梱Nodeの配布bundle内通知を説明する', async () => {
  const notices = await readFile(path.join(root, 'docs/THIRD_PARTY_NOTICES.md'), 'utf8');
  assert.match(notices, /Electron/u);
  assert.match(notices, /Chromium/u);
  assert.match(notices, /Node(?:\.js)?/u);
  assert.match(notices, /LICENSES\.chromium\.html/u);
  assert.match(notices, /Electron 45\.6\.1/u);
  const lock = JSON.parse(await readFile(path.join(root, 'package-lock.json'), 'utf8'));
  assert.equal(lock.packages['node_modules/electron']?.version, '45.6.1');
  assert.equal(lock.packages['node_modules/electron']?.license, 'MIT');
});
