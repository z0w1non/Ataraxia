import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// テストの子プロセスには専用のホームとアプリデータ領域だけを渡す。
export function createTestUserDataEnvironment(repositoryRoot, environment = process.env, { compact = false, temporaryParent } = {}) {
  const repository = path.resolve(repositoryRoot);
  if (realpathSync(repository) !== repository) throw new Error('テスト領域の基点がリンクされています。');
  let parent = temporaryParent === undefined ? repository : path.resolve(temporaryParent);
  if (temporaryParent !== undefined && (!compact || realpathSync(parent) !== parent
      || !lstatSync(parent).isDirectory() || lstatSync(parent).isSymbolicLink())) {
    throw new Error('短縮一時領域の親が不正です。');
  }
  // 各階層を確認してから作成し、既存リンクの先に書き込まない。
  for (const name of temporaryParent === undefined ? ['runtime', compact ? 'g' : 'test-user-data'] : []) {
    parent = path.join(parent, name);
    let info;
    try { info = lstatSync(parent); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      try { mkdirSync(parent); }
      catch (creationError) { if (creationError.code !== 'EEXIST') throw creationError; }
      info = lstatSync(parent);
    }
    if (!info.isDirectory() || info.isSymbolicLink() || realpathSync(parent) !== parent) {
      throw new Error('テスト領域がリンクされています。');
    }
  }
  const realParent = realpathSync(parent);
  if (realParent !== path.resolve(parent) || lstatSync(parent).isSymbolicLink()) throw new Error('テスト領域がリンクされています。');
  const marker = compact ? randomUUID().replaceAll('-', '') : randomUUID();
  const rootName = (compact ? 'o-' : 'owned-') + marker;
  const root = path.join(realParent, rootName);
  const markerPath = path.join(root, '.owner');
  mkdirSync(root);
  try { writeFileSync(markerPath, marker, { flag: 'wx' }); }
  catch (error) { throw new Error('所有マーカーを作成できませんでした。残存領域 ' + root, { cause: error }); }
  const home = path.join(root, 'home');
  const roaming = path.join(root, 'roaming');
  const local = path.join(root, 'local');
  const config = path.join(root, 'config');
  const data = path.join(root, 'data');
  const cache = path.join(root, 'cache');
  const temp = path.join(root, compact ? 't' : 'temp');
  try {
    for (const directory of [home, roaming, local, config, data, cache, temp]) mkdirSync(directory);
  } catch (error) {
    try { cleanup(); }
    catch (cleanupError) { throw new AggregateError([error, cleanupError], 'テスト領域の作成と清掃に失敗しました。'); }
    throw error;
  }
  const overrides = { HOME: home, USERPROFILE: home, APPDATA: roaming, LOCALAPPDATA: local,
    XDG_CONFIG_HOME: config, XDG_DATA_HOME: data, XDG_CACHE_HOME: cache, TEMP: temp, TMP: temp, TMPDIR: temp };
  const env = { ...environment };
  for (const key of Object.keys(env)) if (Object.keys(overrides).some((name) => name.toUpperCase() === key.toUpperCase())) delete env[key];
  Object.assign(env, overrides);
  function verifyTree(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const child = path.join(directory, entry.name);
      const info = lstatSync(child);
      if (info.isSymbolicLink()) throw new Error('テスト領域にリンクが残っています。');
      if (info.isDirectory()) verifyTree(child);
    }
  }
  function cleanup() {
    if (path.basename(root) !== rootName || realpathSync(root) !== root || path.dirname(root) !== realParent
        || !lstatSync(markerPath).isFile() || lstatSync(markerPath).isSymbolicLink()
        || readFileSync(markerPath, 'utf8') !== marker) throw new Error('テスト領域の所有権を確認できません。');
    verifyTree(root);
    // 清掃失敗時も所有権を検証できるよう、マーカーは最後に除去する。
    for (const name of readdirSync(root)) {
      if (name !== '.owner') rmSync(path.join(root, name), { recursive: true, maxRetries: 10, retryDelay: 200 });
    }
    rmSync(markerPath);
    try {
      for (let attempt = 0; ; attempt++) {
        try { rmdirSync(root); break; }
        catch (error) {
          if (error.code !== 'EBUSY' || attempt >= 10) throw error;
          // Windows のプロセス終了後に残る短時間のディレクトリロックを待つ。
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
        }
      }
    }
    catch (error) {
      // Windows が空ディレクトリの削除を一時拒否した場合も所有記録を保持する。
      try { writeFileSync(markerPath, marker, { flag: 'wx' }); }
      catch (restoreError) { throw new AggregateError([error, restoreError], '所有マーカーを復元できませんでした。残存領域 ' + root); }
      throw error;
    }
  }
  return { env, root, cleanup };
}
