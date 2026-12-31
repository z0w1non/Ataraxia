import { createHash, randomUUID } from 'node:crypto';
import { constants, createReadStream, createWriteStream } from 'node:fs';
import { copyFile, link, lstat, mkdir, open, readFile, readdir, realpath, rename, statfs, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { mediaModelAssets, resolveMediaModelAsset } from '../src/domain/media-backend-assets.js';
import { mediaAssetStorageKinds, resolveModelStoragePath } from '../src/domain/model-storage-layout.js';
import { createManagedAssetStorage } from '../src/platform/managed-asset-storage.js';

// 明示した保存元だけを読み、既存の宛先は上書きしない。
async function regular(file) {
  const info = await lstat(file);
  if (!info.isFile() || info.isSymbolicLink() || path.relative(file, await realpath(file)) !== '') {
    throw new Error('リンクまたは通常ファイル以外は再配備できません。');
  }
  return info;
}
async function ensureDirectory(directory) {
  try {
    const info = await lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink() || path.relative(directory, await realpath(directory)) !== '') {
      throw new Error('リンクを含む保存先は使用できません。');
    }
    return;
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const parent = path.dirname(directory);
  if (parent === directory) throw new Error('保存先の親を確認できません。');
  await ensureDirectory(parent);
  try { await mkdir(directory); } catch (error) { if (error.code !== 'EEXIST') throw error; }
  await ensureDirectory(directory);
}
async function digest(file) {
  await regular(file);
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
async function gguf(file) {
  const handle = await open(file, 'r');
  try {
    const header = Buffer.alloc(8);
    const { bytesRead } = await handle.read(header, 0, 8, 0);
    return bytesRead === 8 && header.toString('ascii', 0, 4) === 'GGUF' && [2, 3].includes(header.readUInt32LE(4));
  } finally { await handle.close(); }
}
export async function planModelRedeployment({ source, managedSource, destination }) {
  for (const root of [source, managedSource, destination]) {
    if (typeof root !== 'string' || !path.isAbsolute(root) || path.resolve(root) !== root) throw new Error('絶対パスが必要です。');
  }
  const jobs = [];
  for (const entry of await readdir(source, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.gguf')) continue;
    const file = path.join(source, entry.name);
    const info = await regular(file);
    if (!await gguf(file)) throw new Error('GGUF ヘッダーが無効です。');
    jobs.push({ source: file, destination: path.join(resolveModelStoragePath(destination, 'main', path), entry.name),
      bytes: info.size, sha256: await digest(file) });
  }
  const storage = createManagedAssetStorage({ root: managedSource });
  for (const item of mediaModelAssets) {
    const asset = resolveMediaModelAsset(item.id);
    const installed = await storage.inspect(asset);
    if (!installed) continue;
    if (asset.format !== 'file' || path.basename(asset.entry) !== asset.entry) throw new Error('未対応の資産形式です。');
    jobs.push({ source: path.join(installed.directory, asset.entry),
      destination: path.join(resolveModelStoragePath(destination, mediaAssetStorageKinds[item.id], path), asset.entry),
      bytes: asset.bytes, sha256: asset.sha256 });
  }
  for (const job of jobs) {
    if (path.relative(job.source, job.destination) === '') throw new Error('保存元と保存先が同じです。');
    try {
      const info = await regular(job.destination);
      if (info.size !== job.bytes || await digest(job.destination) !== job.sha256) throw new Error('宛先に異なるファイルがあります。');
      job.existing = true;
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return jobs;
}
export async function applyModelRedeployment(jobs, destination) {
  const available = await statfs(destination);
  const needed = jobs.filter(job => !job.existing).reduce((sum, job) => sum + job.bytes, 0);
  const largest = Math.max(0, ...jobs.filter(job => !job.existing).map(job => job.bytes));
  if (BigInt(needed + largest) > BigInt(available.bavail) * BigInt(available.bsize)) throw new Error('再配備先の空き容量が不足しています。');
  for (const job of jobs) {
    if (job.existing) continue;
    await ensureDirectory(path.dirname(job.destination));
    const before = await regular(job.source);
    if (before.size !== job.bytes) throw new Error('保存元の容量が変わりました。');
    const temporary = path.join(path.dirname(job.destination), '.ataraxia-redeploy-' + randomUUID());
    let created = false;
    try {
      const hash = createHash('sha256');
      const verify = new Transform({ transform(chunk, _encoding, callback) { hash.update(chunk); callback(null, chunk); } });
      const output = createWriteStream(temporary, { flags: 'wx', mode: 0o600 });
      output.once('open', () => { created = true; });
      await pipeline(createReadStream(job.source), verify, output);
      const after = await regular(job.source);
      if (hash.digest('hex') !== job.sha256 || after.size !== before.size || after.mtimeMs !== before.mtimeMs
          || (await regular(temporary)).size !== job.bytes || await digest(temporary) !== job.sha256) {
        throw new Error('再配備中に指紋が一致しませんでした。');
      }
      // 同じディレクトリ内で宛先を排他的に作成する。リンク非対応時も上書きしない。
      try { await link(temporary, job.destination); }
      catch (error) {
        if (!['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'EXDEV'].includes(error.code)) throw error;
        await copyFile(temporary, job.destination, constants.COPYFILE_EXCL);
        if (await digest(job.destination) !== job.sha256) throw new Error('宛先の指紋が一致しません。');
      }
    } finally {
      if (created) await unlink(temporary);
    }
  }
}

// 配置先を照合済みのファイルに切り替える。設定の原本は別名で保持する。
export async function configureRedeployedModels(jobs, destination, configFile) {
  if (configFile !== path.join(path.dirname(destination), 'config.json')) throw new Error('設定の保存先が一致しません。');
  await regular(configFile);
  const original = await readFile(configFile);
  const config = JSON.parse(original.toString('utf8'));
  const paths = config.koboldcpp?.paths;
  if (!paths || !['model_directories', 'transcription_model_directories', 'embedding_model_directories']
    .every(key => Array.isArray(paths[key])) || (config.model_storage_directory && path.resolve(config.model_storage_directory) !== destination)) {
    throw new Error('現行のモデル設定を確認できません。');
  }
  const selected = {};
  for (const [kind, field, directoryField] of [['main', 'model_file', 'model_directories'],
    ['transcription', 'transcription_model_file', 'transcription_model_directories'],
    ['embedding', 'embedding_model_file', 'embedding_model_directories']]) {
    const directory = resolveModelStoragePath(destination, kind, path);
    const candidates = jobs.filter(job => path.dirname(job.destination) === directory);
    const previous = typeof paths[field] === 'string' ? path.basename(paths[field]) : '';
    const match = candidates.find(job => path.basename(job.destination).toLowerCase() === previous.toLowerCase())
      ?? (kind === 'main' ? candidates.find(job => path.basename(job.destination) === 'Phi-4-mini-instruct-Q4_K_M.gguf')
        : kind === 'transcription' ? candidates.find(job => path.basename(job.destination) === 'whisper-small-q5_1.bin') : null);
    if (match) {
      if ((await regular(match.destination)).size !== match.bytes || await digest(match.destination) !== match.sha256) throw new Error('再配備先の指紋が一致しません。');
      paths[field] = match.destination;
      selected[kind] = path.basename(match.destination);
    } else if (previous) {
      // 利用できない選択は起動を妨げるため解除する。原設定はバックアップに保持する。
      const configured = paths[field];
      let exists = false;
      if (path.isAbsolute(configured)) { try { await regular(configured); exists = true; } catch (error) { if (error.code !== 'ENOENT') throw error; } }
      if (!exists) {
        paths[field] = '';
        if (kind === 'embedding') for (const profile of config.koboldcpp.connection_profiles ?? []) {
          if (profile.embedding_model_id === previous) profile.embedding_model_id = '';
        }
      }
    }
    if (!paths[directoryField].some(root => path.isAbsolute(root) && path.relative(root, directory) === '')) paths[directoryField].unshift(directory);
  }
  if (!paths.model_file) throw new Error('使用可能な主モデルを選択できません。');
  if (!(await readFile(configFile)).equals(original)) throw new Error('設定が処理中に変更されました。');
  const suffix = randomUUID(), backup = configFile + '.before-redeploy-' + suffix, temporary = configFile + '.redeploy-' + suffix;
  await copyFile(configFile, backup, constants.COPYFILE_EXCL);
  let created = false;
  try {
    await writeFile(temporary, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 }); created = true;
    if (!(await readFile(configFile)).equals(original)) throw new Error('設定が処理中に変更されました。');
    await rename(temporary, configFile); created = false;
  } finally { if (created) await unlink(temporary); }
  return { selected, backup };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const option = name => { const index = args.indexOf(name); return index < 0 ? null : args[index + 1]; };
  const roots = { source: option('--source'), managedSource: option('--managed-source'), destination: option('--destination') };
  const jobs = await planModelRedeployment(roots);
  if (args.includes('--configure') && !args.includes('--apply')) throw new Error('設定変更には --apply が必要です。');
  if (args.includes('--apply')) await applyModelRedeployment(jobs, roots.destination);
  const configured = args.includes('--configure') ? await configureRedeployedModels(jobs, roots.destination, option('--config')) : null;
  console.log(JSON.stringify({ mode: args.includes('--apply') ? 'applied' : 'preview', files: jobs.length,
    bytes: jobs.reduce((sum, job) => sum + job.bytes, 0), alreadyPresent: jobs.filter(job => job.existing).length,
    ...(configured ? { configured } : {}) }));
}
