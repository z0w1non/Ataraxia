import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function parseNoticeRows(markdown) {
  const rows = markdown.split(/\r?\n/u)
    .filter((line) => line.startsWith('| `'))
    .map((line) => {
      const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
      const name = cells[0].match(/^`([^`]+)`$/u)?.[1];
      const version = cells[1];
      const license = cells[2];
      const licensePath = cells.at(-1).match(/\]\(([^)]+)\)/u)?.[1];
      return [name, { version, license, licensePath }];
    });
  const result = new Map(rows);
  assert.equal(result.size, rows.length, '通知表のパッケージ名を重複させないでください');
  assert.ok(!result.has(undefined), '通知表に有効なパッケージ名を記載してください');
  return result;
}

// この版のnpm配布物にはLICENSEが含まれないため、収録済み本文の変更には再確認を要する。
const licensesWithoutPackageFile = new Map([
  ['@nodable/entities@3.1.0', '750cb3fb6362804957ef52caaf9b5c824015be44d494637330d7cd8834d31d40'],
]);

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
    assert.ok(licensePath.startsWith(`${path.join(root, 'licenses')}${path.sep}`), `${dependency.name} のライセンス参照をlicenses内に限定してください`);
    const licenseBytes = await readFile(licensePath);
    const licenseText = licenseBytes.toString('utf8');
    const packageDirectory = path.join(root, 'node_modules', dependency.name);
    const installedManifest = JSON.parse(await readFile(path.join(packageDirectory, 'package.json'), 'utf8'));
    assert.equal(installedManifest.version, dependency.version, `${dependency.name} のインストール版を確認してください`);
    const upstreamFiles = (await readdir(packageDirectory)).filter((file) => /^licen[cs]e(?:\.|$)/iu.test(file));
    if (upstreamFiles.length === 0) {
      const expectedHash = licensesWithoutPackageFile.get(`${dependency.name}@${dependency.version}`);
      assert.ok(expectedHash, `${dependency.name} の配布物にライセンス本文がありません。出典を確認してください`);
      assert.equal(createHash('sha256').update(licenseBytes).digest('hex'), expectedHash,
        `${dependency.name} の収録本文が変わりました。出典を再確認してください`);
    } else {
      const upstreamTexts = await Promise.all(upstreamFiles.map((file) => readFile(path.join(packageDirectory, file))));
      assert.ok(upstreamTexts.some((text) => text.equals(licenseBytes)), `${dependency.name} の本文をnpm配布物と一致させてください`);
    }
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
