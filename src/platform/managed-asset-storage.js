import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, lstat, mkdir, open, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { extractVerifiedZip, safeAssetRelativePath } from './verified-zip-extraction.js';
import { createWindows7zExtractor } from './windows-7z-extraction.js';
import { createWindowsZipInventoryExtractor } from './windows-zip-inventory-extraction.js';

const owner = 'ataraxia-managed-assets-v1';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
const integrity = () => Object.assign(new Error('Managed asset integrity failed.'), { code: 'ASSET_INTEGRITY_FAILED' });
const absent = error => error?.code === 'ENOENT';
async function hashFile(file, signal) {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of createReadStream(file, { signal })) { hash.update(chunk); bytes += chunk.length; }
  return { bytes, sha256: hash.digest('hex') };
}
async function realDirectory(directory) {
  const info = await lstat(directory);
  if (!info.isDirectory() || info.isSymbolicLink() || path.relative(directory, await realpath(directory)) !== '') throw integrity();
}
async function noLinks(directory) {
  await realDirectory(directory);
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw integrity();
    if (entry.isDirectory()) await noLinks(file);
    else if (!entry.isFile()) throw integrity();
  }
}
async function regularFile(file) {
  const info = await lstat(file);
  if (!info.isFile() || info.isSymbolicLink() || path.relative(file, await realpath(file)) !== '') throw integrity();
  return info;
}
function trustedUrl(value, hosts) {
  let url;
  try { url = new URL(value); } catch { throw integrity(); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash
      || !Array.isArray(hosts) || !hosts.includes(url.hostname)) throw integrity();
  return url;
}

export function createManagedAssetStorage({ root, createParent = false, fetchImpl = globalThis.fetch, extract7z = createWindows7zExtractor(), extractZipInventory = createWindowsZipInventoryExtractor() } = {}) {
  const verifiedFiles = new Map();
  const fileStamp = info => [info.dev, info.ino, info.size, info.mtimeMs, info.ctimeMs].join(':');
  if (typeof root !== 'string' || !path.isAbsolute(root) || typeof fetchImpl !== 'function'
      || typeof extract7z !== 'function' || typeof extractZipInventory !== 'function') throw new TypeError('Invalid asset storage.');
  root = path.resolve(root);
  const stages = new WeakSet();
  async function ensureRoot() {
    if (createParent) await mkdir(path.dirname(root), { recursive: true });
    try { await mkdir(root); await writeFile(path.join(root, '.owner'), owner, { flag: 'wx' }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    await realDirectory(root);
    await regularFile(path.join(root, '.owner'));
    if (await readFile(path.join(root, '.owner'), 'utf8') !== owner) throw integrity();
  }
  async function checkStage(stage) {
    if (!stages.has(stage) || !uuid.test(stage.id)) throw integrity();
    await realDirectory(root);
    await realDirectory(stage.directory);
    await regularFile(path.join(stage.directory, '.owner'));
    const marker = JSON.parse(await readFile(path.join(stage.directory, '.owner'), 'utf8'));
    if (marker.owner !== owner || marker.id !== stage.id || marker.sha256 !== stage.sha256) throw integrity();
  }
  const filesFor = asset => {
    if (['7z', 'zip-inventory'].includes(asset.format)) {
      if (!Array.isArray(asset.requiredFiles) || !asset.requiredFiles.length
          || asset.requiredFiles.some(file => !safeAssetRelativePath(file))) throw integrity();
      return [];
    }
    const files = asset.format === 'file' ? [{ path: asset.entry, bytes: asset.bytes, sha256: asset.sha256 }] : asset.files;
    if (!Array.isArray(files) || !files.length || files.some(file => !safeAssetRelativePath(file.path)
        || !Number.isSafeInteger(file.bytes) || file.bytes < 0 || !/^[a-f0-9]{64}$/u.test(file.sha256))
        || new Set(files.map(file => file.path.toLowerCase())).size !== files.length
        || files.reduce((sum, file) => sum + file.bytes, 0) !== asset.expandedBytes) throw integrity();
    return files;
  };
  const inventoryName = '.ataraxia-verified-inventory.json';
  async function inventory(content, asset, signal) {
    await noLinks(content);
    const files = [];
    let total = 0;
    async function visit(directory, prefix = '') {
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        const relative = prefix + entry.name, target = path.join(directory, entry.name);
        if (!safeAssetRelativePath(relative) || relative === inventoryName) throw integrity();
        if (entry.isDirectory()) { await visit(target, relative + '/'); continue; }
        const observed = await hashFile(target, signal);
        total += observed.bytes;
        if (!Number.isSafeInteger(total) || total > asset.expandedBytes || files.length >= 100000) throw integrity();
        files.push({ path: relative, ...observed });
      }
    }
    await visit(content);
    if (asset.requiredFiles.some(file => !files.some(entry => entry.path === file))) throw integrity();
    files.sort((a, b) => a.path.localeCompare(b.path, 'en'));
    const data = JSON.stringify(files);
    if (Buffer.byteLength(data) > 32 * 1024 ** 2) throw integrity();
    await writeFile(path.join(content, inventoryName), data, { flag: 'wx' });
  }
  async function verifyInventory(content, asset, signal, expectedHash, statusOnly = false) {
    const file = path.join(content, inventoryName);
    const info = await regularFile(file);
    if (info.size > 32 * 1024 ** 2) throw integrity();
    const data = await readFile(file);
    if (expectedHash && createHash('sha256').update(data).digest('hex') !== expectedHash) throw integrity();
    const files = JSON.parse(data.toString('utf8'));
    if (!Array.isArray(files) || files.length > 100000
        || files.some(item => !safeAssetRelativePath(item.path) || item.path === inventoryName
          || !Number.isSafeInteger(item.bytes) || item.bytes < 0 || !/^[a-f0-9]{64}$/u.test(item.sha256))
        || new Set(files.map(item => item.path.toLowerCase())).size !== files.length
        || files.reduce((sum, item) => sum + item.bytes, 0) > asset.expandedBytes
        || asset.requiredFiles.some(file => !files.some(item => item.path === file))) throw integrity();
    // 表示では検証済み台帳と必須ファイルを確認する。全ファイルの検証は実行時に行う。
    if (statusOnly) {
      await realDirectory(content);
      for (const name of asset.requiredFiles) {
        const item = files.find(file => file.path === name);
        if ((await regularFile(path.join(content, ...name.split('/')))).size !== item.bytes) throw integrity();
      }
      return;
    }
    await noLinks(content);
    const expected = new Map(files.map(item => [item.path, item]));
    async function visit(directory, prefix = '') {
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        const relative = prefix + entry.name, target = path.join(directory, entry.name);
        if (relative === inventoryName) continue;
        if (entry.isDirectory()) { await visit(target, relative + '/'); continue; }
        const item = expected.get(relative);
        if (!item) throw integrity();
        if (statusOnly) {
          if ((await regularFile(target)).size !== item.bytes) throw integrity();
        } else {
          const actual = await hashFile(target, signal);
          if (actual.bytes !== item.bytes || actual.sha256 !== item.sha256) throw integrity();
        }
        expected.delete(relative);
      }
    }
    await visit(content);
    if (expected.size) throw integrity();
  }
  async function verifyContent(content, asset, signal, statusOnly = false) {
    await noLinks(content);
    const expected = new Map(filesFor(asset).map(file => [file.path, file]));
    async function visit(directory, prefix = '') {
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        const relative = prefix + entry.name, target = path.join(directory, entry.name);
        if (entry.isDirectory()) { await visit(target, relative + '/'); continue; }
        const file = expected.get(relative);
        if (!file) throw integrity();
        const before = await regularFile(target);
        if (statusOnly) {
          if (before.size !== file.bytes) throw integrity();
        } else {
          const stamp = fileStamp(before) + ':' + file.sha256;
          if (asset.format !== 'file' || verifiedFiles.get(target) !== stamp) {
            const actual = await hashFile(target, signal);
            if (actual.bytes !== file.bytes || actual.sha256 !== file.sha256 || fileStamp(await regularFile(target)) !== fileStamp(before)) throw integrity();
            if (asset.format === 'file') {
              if (verifiedFiles.size >= 64) verifiedFiles.delete(verifiedFiles.keys().next().value);
              verifiedFiles.set(target, stamp);
            }
          }
        }
        expected.delete(relative);
      }
    }
    await visit(content);
    if (expected.size) throw integrity();
  }
  async function compareManualContent(source, verified, signal) {
    await noLinks(source);
    async function visit(relative = '') {
      const original = path.join(source, relative), reference = path.join(verified, relative);
      const entries = await readdir(original, { withFileTypes: true });
      const expected = (await readdir(reference, { withFileTypes: true }))
        .filter(entry => relative || entry.name !== inventoryName);
      if (entries.length !== expected.length) throw integrity();
      for (const entry of entries) {
        signal?.throwIfAborted();
        const match = expected.find(item => item.name === entry.name);
        if (!match || entry.isDirectory() !== match.isDirectory() || entry.isFile() !== match.isFile()) throw integrity();
        const child = path.join(relative, entry.name);
        if (entry.isDirectory()) await visit(child);
        else {
          const a = await hashFile(path.join(source, child), signal);
          const b = await hashFile(path.join(verified, child), signal);
          if (a.bytes !== b.bytes || a.sha256 !== b.sha256) throw integrity();
        }
      }
    }
    await visit();
  }
  return Object.freeze({
    // 手動配置は管理領域の隣に置く。入力を変更せず、検証済みの内容だけを管理領域へ登録する。
    async reconcile(asset, { signal, statusOnly = false, executeExtraction = operation => operation() } = {}) {
      const installed = await this.inspect(asset, { signal, statusOnly });
      if (installed) return installed;
      const manual = root + '-manual';
      const source = path.join(manual, asset.id);
      try { await realDirectory(manual); await realDirectory(source); }
      catch (error) { if (absent(error)) return null; throw error; }
      // 配布アーカイブの公式ハッシュを検証する。展開物だけでは配布元を証明できない。
      let payload = path.join(source, 'payload');
      if (asset.format === 'file') {
        try { await regularFile(payload); }
        catch (error) {
          if (!absent(error)) throw error;
          payload = path.join(source, ...asset.entry.split('/'));
        }
      }
      const info = await regularFile(payload);
      if (info.size !== asset.bytes) throw integrity();
      const observed = await hashFile(payload, signal);
      if (observed.sha256 !== asset.sha256 || observed.bytes !== asset.bytes) throw integrity();
      await ensureRoot();
      const id = randomUUID(), directory = path.join(root, 'stage-' + id);
      await mkdir(directory);
      await writeFile(path.join(directory, '.owner'), JSON.stringify({ owner, id, sha256: asset.sha256 }), { flag: 'wx' });
      const stage = Object.freeze({ id, directory, sha256: asset.sha256 });
      stages.add(stage);
      try {
        await executeExtraction(async () => {
          signal?.throwIfAborted();
          await copyFile(payload, path.join(directory, 'payload'), 1);
          await this.verify(stage, asset, { signal });
          await this.extract(stage, asset, { signal });
          await this.verify(stage, asset, { signal, extracted: true });
          if (asset.format !== 'file') {
            const content = path.join(source, 'content');
            try { await realDirectory(content); }
            catch (error) { if (absent(error)) return; throw error; }
            await compareManualContent(content, path.join(directory, 'content'), signal);
          }
        });
        return await this.activate(stage, asset, { signal });
      } finally { await this.discard(stage); }
    },
    async partial(asset, { signal } = {}) {
      try { await realDirectory(root); } catch (error) { if (absent(error)) return null; throw error; }
      await regularFile(path.join(root, '.owner'));
      if (await readFile(path.join(root, '.owner'), 'utf8') !== owner) throw integrity();
      const candidates = [];
      for (const entry of await readdir(root, { withFileTypes: true })) {
        signal?.throwIfAborted();
        if (!entry.isDirectory() || !entry.name.startsWith('stage-')) continue;
        const id = entry.name.slice(6);
        if (!uuid.test(id)) continue;
        const directory = path.join(root, entry.name);
        try {
          await realDirectory(directory);
          const marker = path.join(directory, '.owner'), info = await regularFile(marker);
          const record = JSON.parse(await readFile(marker, 'utf8'));
          if (record.owner !== owner || record.id !== id || record.sha256 !== asset.sha256) continue;
          const names = await readdir(directory);
          if (names.some(name => !['.owner', 'payload', 'content', 'pointer'].includes(name))) continue;
          if (names.includes('payload') && (await regularFile(path.join(directory, 'payload'))).size > asset.bytes) continue;
          if (names.includes('content')) await noLinks(path.join(directory, 'content'));
          if (names.includes('pointer')) await regularFile(path.join(directory, 'pointer'));
          candidates.push({ id, time: info.mtimeMs });
        } catch (error) {
          if (!absent(error) && error.code !== 'ASSET_INTEGRITY_FAILED' && !(error instanceof SyntaxError)) throw error;
        }
      }
      candidates.sort((a, b) => b.time - a.time || a.id.localeCompare(b.id, 'en'));
      return candidates[0]?.id ?? null;
    },
    async inspect(asset, { signal, reportIntegrity = false, statusOnly = false } = {}) {
      filesFor(asset); trustedUrl(asset.url, asset.hosts);
      if (!asset.platforms.includes(process.platform) || (asset.architectures && !asset.architectures.includes(process.arch))
          || (asset.format === 'file' && !asset.magic && asset.signature !== 'safetensors')
          || (asset.signature !== undefined && asset.signature !== 'safetensors')
          || (asset.magic !== undefined && (typeof asset.magic !== 'string'
            || !/^(?:[a-f0-9]{2}){1,32}$/u.test(asset.magic)))) throw integrity();
      try { await realDirectory(root); } catch (error) { if (absent(error)) return null; throw error; }
      await regularFile(path.join(root, '.owner'));
      if (await readFile(path.join(root, '.owner'), 'utf8') !== owner) throw integrity();
      const pointer = path.join(root, 'active-' + asset.id + '.json');
      try { await regularFile(pointer); } catch (error) { if (absent(error)) return null; throw error; }
      const current = JSON.parse(await readFile(pointer, 'utf8'));
      if (current.owner !== owner || current.id !== asset.id) throw integrity();
      if (current.sha256 !== asset.sha256 || current.version !== asset.version) {
        if (reportIntegrity) throw integrity();
        return null;
      }
      const prefix = 'version-' + asset.sha256 + '-';
      if (typeof current.directory !== 'string' || !current.directory.startsWith(prefix)
          || !uuid.test(current.directory.slice(prefix.length))) throw integrity();
      const directory = path.join(root, current.directory);
      try {
        if (['7z', 'zip-inventory'].includes(asset.format)) {
          if (!/^[a-f0-9]{64}$/u.test(current.inventorySha256)) throw integrity();
          await verifyInventory(directory, asset, signal, current.inventorySha256, statusOnly);
        } else await verifyContent(directory, asset, signal, statusOnly);
      }
      catch (error) {
        signal?.throwIfAborted();
        if (absent(error) || error.code === 'ASSET_INTEGRITY_FAILED') {
          if (reportIntegrity) throw integrity();
          return null;
        }
        throw error;
      }
      return { id: asset.id, version: asset.version, directory };
    },
    async plan(asset) {
      filesFor(asset); trustedUrl(asset.url, asset.hosts);
      if (!asset.platforms.includes(process.platform) || (asset.architectures && !asset.architectures.includes(process.arch))
          || (asset.format === 'file' && !asset.magic && asset.signature !== 'safetensors')
          || (asset.signature !== undefined && asset.signature !== 'safetensors') || (asset.magic !== undefined
          && (typeof asset.magic !== 'string' || !/^(?:[a-f0-9]{2}){1,32}$/u.test(asset.magic)))) throw integrity();
      await ensureRoot();
      const common = { ram_bytes: 0, vram_bytes: 0 };
      return { paths: { destination: root, temporary: root }, requirements: {
        acquisition: { ...common, storage_bytes: asset.expandedBytes, temporary_bytes: asset.bytes },
        extraction: { ...common, storage_bytes: asset.expandedBytes, temporary_bytes: asset.bytes }
      } };
    },
    async open(asset, _plan, { resumeId, signal } = {}) {
      signal?.throwIfAborted();
      await ensureRoot();
      const id = resumeId ?? randomUUID();
      if (!uuid.test(id)) throw integrity();
      const directory = path.join(root, 'stage-' + id);
      if (resumeId === undefined) {
        await mkdir(directory);
        await writeFile(path.join(directory, '.owner'), JSON.stringify({ owner, id, sha256: asset.sha256 }), { flag: 'wx' });
      }
      const stage = Object.freeze({ id, directory, sha256: asset.sha256 });
      stages.add(stage);
      await checkStage(stage);
      if (resumeId !== undefined) {
        // 中断した展開だけを取り除き、検証対象の取得済みペイロードは保持する。
        const names = await readdir(directory);
        if (names.some(name => !['.owner', 'payload', 'content', 'pointer'].includes(name))) throw integrity();
        if (names.includes('content')) {
          const content = path.join(directory, 'content');
          await noLinks(content); await rm(content, { recursive: true });
        }
        if (names.includes('pointer')) {
          const pointer = path.join(directory, 'pointer');
          await regularFile(pointer); await rm(pointer);
        }
      }
      return stage;
    },
    async download(stage, asset, { signal, onProgress } = {}) {
      await checkStage(stage);
      const payload = path.join(stage.directory, 'payload');
      let offset = 0;
      try { offset = (await regularFile(payload)).size; } catch (error) { if (!absent(error)) throw error; }
      if (offset > asset.bytes) throw integrity();
      if (offset === asset.bytes) return;
      let url = trustedUrl(asset.url, asset.hosts), response;
      const timeoutMs = asset.downloadTimeoutMs ?? 900_000;
      if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 10_800_000) throw integrity();
      const timeout = AbortSignal.timeout(timeoutMs);
      const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
      for (let count = 0; count <= 5; count++) {
        response = await fetchImpl(url.href, { method: 'GET', redirect: 'manual', credentials: 'omit', cache: 'no-store',
          headers: offset ? { range: 'bytes=' + offset + '-' } : {}, signal: combined });
        if (![301, 302, 303, 307, 308].includes(response.status)) break;
        const location = response.headers.get('location');
        await response.body?.cancel();
        if (!location || count === 5) throw integrity();
        url = trustedUrl(new URL(location, url).href, asset.hosts);
      }
      // 一時障害や Range 非対応では既存の部分ファイルへ書かず、再開可能な状態を保つ。
      if ([408, 425, 429].includes(response.status) || response.status >= 500) {
        await response.body?.cancel();
        throw Object.assign(new Error('Managed asset HTTP service is unavailable.'), { code: 'ASSET_HTTP_UNAVAILABLE' });
      }
      if (offset && response.status === 200) {
        await response.body?.cancel();
        throw Object.assign(new Error('Managed asset range requests are unavailable.'), { code: 'ASSET_RANGE_UNAVAILABLE' });
      }
      if (!response.ok || !response.body?.getReader || (offset && (response.status !== 206
          || response.headers.get('content-range') !== `bytes ${offset}-${asset.bytes - 1}/${asset.bytes}`))
          || (!offset && response.status !== 200)) { await response.body?.cancel(); throw integrity(); }
      const handle = await open(payload, offset ? 'a' : 'wx', 0o600);
      const reader = response.body.getReader();
      let progress = Math.floor(offset * 100 / asset.bytes);
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          signal?.throwIfAborted();
          const chunk = Buffer.from(value);
          offset += chunk.length;
          if (offset > asset.bytes) throw integrity();
          let written = 0;
          while (written < chunk.length) {
            const result = await handle.write(chunk, written, chunk.length - written);
            if (!result.bytesWritten) throw new Error('Asset write failed.');
            written += result.bytesWritten;
          }
          const percent = Math.floor(offset * 100 / asset.bytes);
          if (percent > progress) { progress = percent; onProgress?.(offset); }
        }
      } catch (error) { await reader.cancel().catch(() => {}); throw error; }
      finally { reader.releaseLock(); await handle.close(); }
      if (offset !== asset.bytes) throw new Error('Asset download was interrupted.');
    },
    async verify(stage, asset, { signal, extracted = false } = {}) {
      await checkStage(stage);
      if (!extracted) {
        const payload = path.join(stage.directory, 'payload');
        await regularFile(payload);
        const actual = await hashFile(payload, signal);
        if (actual.bytes !== asset.bytes || actual.sha256 !== asset.sha256) throw integrity();
        if (asset.magic) {
          const handle = await open(payload, 'r');
          try {
            const bytes = Buffer.alloc(Buffer.from(asset.magic, 'hex').length);
            await handle.read(bytes, 0, bytes.length, 0);
            if (bytes.toString('hex') !== asset.magic.toLowerCase()) throw integrity();
          } finally { await handle.close(); }
        }
        if (asset.signature === 'safetensors') {
          const handle = await open(payload, 'r');
          try {
            const header = Buffer.alloc(9);
            const { bytesRead } = await handle.read(header, 0, header.length, 0);
            const length = header.readBigUInt64LE(0);
            if (bytesRead !== 9 || length < 2n || length > 100000000n || length + 8n > BigInt(asset.bytes)
                || header[8] !== 0x7b) throw integrity();
          } finally { await handle.close(); }
        }
      } else {
        const content = path.join(stage.directory, 'content');
        if (['7z', 'zip-inventory'].includes(asset.format)) await verifyInventory(content, asset, signal);
        else await verifyContent(content, asset, signal);
      }
    },
    async extract(stage, asset, { signal } = {}) {
      await checkStage(stage);
      const content = path.join(stage.directory, 'content');
      await mkdir(content);
      const payload = path.join(stage.directory, 'payload');
      if (['7z', 'zip-inventory'].includes(asset.format)) {
        await (asset.format === '7z' ? extract7z : extractZipInventory)(payload, content, asset.expandedBytes, { signal });
        await inventory(content, asset, signal);
      } else if (asset.format === 'zip') await extractVerifiedZip(payload, content, filesFor(asset), { signal });
      else {
        const target = path.join(content, ...asset.entry.split('/'));
        await mkdir(path.dirname(target), { recursive: true });
        await copyFile(payload, target, 1);
      }
    },
    async activate(stage, asset, { signal } = {}) {
      await checkStage(stage); signal?.throwIfAborted();
      const version = path.join(root, 'version-' + asset.sha256 + '-' + stage.id);
      const pointer = path.join(root, 'active-' + asset.id + '.json');
      try {
        await regularFile(pointer);
        const old = JSON.parse(await readFile(pointer, 'utf8'));
        if (old.owner !== owner || old.id !== asset.id) throw integrity();
      } catch (error) { if (!absent(error)) throw error; }
      const temporary = path.join(stage.directory, 'pointer');
      const inventorySha256 = ['7z', 'zip-inventory'].includes(asset.format)
        ? (await hashFile(path.join(stage.directory, 'content', inventoryName), signal)).sha256 : undefined;
      await writeFile(temporary, JSON.stringify({ owner, id: asset.id, version: asset.version, sha256: asset.sha256,
        directory: path.basename(version), inventorySha256 }), { flag: 'wx' });
      // 既存版を上書きしない。切替失敗時は検証済み内容をステージへ戻す。
      try { await lstat(version); throw integrity(); } catch (error) { if (!absent(error)) throw error; }
      const content = path.join(stage.directory, 'content');
      await rename(content, version);
      try {
        signal?.throwIfAborted();
        await rename(temporary, pointer);
      } catch (error) { await rename(version, content); throw error; }
      return { id: asset.id, version: asset.version, directory: version };
    },
    async discard(stage, { preserve = false } = {}) {
      await checkStage(stage);
      if (preserve) return;
      await noLinks(stage.directory);
      await rm(stage.directory, { recursive: true });
      stages.delete(stage);
    }
  });
}
