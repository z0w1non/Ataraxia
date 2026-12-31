import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, constants } from 'node:fs';
import { open, mkdir, lstat, realpath, rename, unlink, copyFile, chmod } from 'node:fs/promises';
import { arePathsEqualForPlatform, createNodePathAdapter } from './node-path-adapter.js';

const releaseHosts = new Set(['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com', 'github-releases.githubusercontent.com']);
const allowedAssets = new Set(['koboldcpp.exe', 'koboldcpp-nocuda.exe', 'koboldcpp-oldpc.exe',
  'koboldcpp-linux-x64', 'koboldcpp-linux-x64-nocuda', 'koboldcpp-linux-x64-oldpc', 'koboldcpp-mac-arm64']);
const redirects = new Set([301, 302, 303, 307, 308]);

export async function placeVerifiedKoboldCpp({ source, directory, asset, pathApi, signal }) {
  if (!allowedAssets.has(asset.name) || !/^[a-f\d]{64}$/u.test(asset.sha256)) throw new Error('Invalid KoboldCpp asset.');
  await ensureRealDirectory(directory, (a, b) => arePathsEqualForPlatform(a, b, process.platform), pathApi);
  const target = pathApi.join(directory, asset.name);
  try {
    const existing = await lstat(target);
    if (!existing.isFile() || existing.isSymbolicLink() || existing.nlink !== 1
        || !arePathsEqualForPlatform(target, await realpath(target), process.platform)) throw new Error('Unsafe KoboldCpp executable.');
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const temporary = pathApi.join(directory, '.ataraxia-koboldcpp-' + randomUUID());
  let created = false;
  try {
    signal?.throwIfAborted();
    await copyFile(source, temporary, constants.COPYFILE_EXCL); created = true;
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(temporary, { signal })) hash.update(chunk);
    if (hash.digest('hex') !== asset.sha256) throw new Error('KoboldCpp copy failed verification.');
    if (process.platform !== 'win32') await chmod(temporary, 0o755);
    signal?.throwIfAborted();
    await rename(temporary, target); created = false;
    return asset.sha256;
  } finally { if (created) await unlink(temporary); }
}

function trustedUrl(value, allowedHosts) {
  let url;
  try { url = new URL(value); } catch { throw new TypeError('KoboldCpp download URL is invalid.'); }
  if (url.protocol !== 'https:' || !allowedHosts.has(url.hostname) || url.username || url.password
      || (url.port && url.port !== '443') || url.hash) throw new TypeError('KoboldCpp download URL is outside the official HTTPS hosts.');
  return url;
}

async function ensureRealDirectory(directoryPath, pathsEqual, pathApi) {
  try { await mkdir(directoryPath, { recursive: true }); } catch (error) { if (error?.code !== 'EEXIST') throw error; }
  const info = await lstat(directoryPath);
  if (!info.isDirectory() || info.isSymbolicLink()) throw Object.assign(new Error('KoboldCpp install directory must be a real directory.'), { code: 'UNSAFE_DIRECTORY' });
  const actual = pathApi.normalize(await realpath(directoryPath));
  const expected = pathApi.normalize(directoryPath);
  const same = pathsEqual(actual, expected);
  if (!same) throw Object.assign(new Error('KoboldCpp install directory traverses a symbolic link.'), { code: 'UNSAFE_DIRECTORY' });
}

export function createKoboldCppDownloadPort({ fetchImpl = globalThis.fetch, platform = process.platform,
pathApi = createNodePathAdapter({ platform }).pathApi,
pathsEqual = (actual, expected) => arePathsEqualForPlatform(actual, expected, platform),
setExecutableMode = async (file, mode) => {
  const handle = await open(file, 'r+'); try { await handle.chmod(mode); } finally { await handle.close(); }
}, createStageWriter = async (directory, name, id) => {
  const fileHandle = await open(pathApi.join(directory, `.${name}.${id}.download`), 'wx', 0o600);
  return { write: async (chunk) => {
    let offset = 0;
    while (offset < chunk.length) {
      const { bytesWritten } = await fileHandle.write(chunk, offset, chunk.length - offset);
      if (!bytesWritten) throw new Error('KoboldCpp staging file stopped accepting data.');
      offset += bytesWritten;
    }
  }, close: async () => fileHandle.close(), abort: async () => { try { await fileHandle.close(); } catch {} } };
}, installVerifiedStage, removeStage = async (directory, name, id) => { try { await unlink(pathApi.join(directory, `.${name}.${id}.download`)); } catch (error) { if (error?.code !== 'ENOENT') throw error; } },
createTemporaryId = randomUUID, timeoutMs = 900_000, maxBytes = 4_294_967_296 } = {}) {
  if (typeof fetchImpl !== 'function' || typeof createStageWriter !== 'function'
      || (installVerifiedStage !== undefined && typeof installVerifiedStage !== 'function')
      || typeof setExecutableMode !== 'function' || !['win32', 'darwin', 'linux'].includes(platform) || typeof pathsEqual !== 'function'
      || !['resolve', 'normalize', 'join', 'dirname', 'basename'].every((operation) => typeof pathApi?.[operation] === 'function')
      || typeof removeStage !== 'function' || typeof createTemporaryId !== 'function'
      || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 1_800_000
      || !Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new TypeError('KoboldCpp download adapter configuration is invalid.');

  const installStage = installVerifiedStage ?? (async (directory, name, id, mode) => {
    const stage = pathApi.join(directory, `.${name}.${id}.download`);
    if (platform !== 'win32') await setExecutableMode(stage, mode);
    await rename(stage, pathApi.join(directory, name));
  });

  return async function downloadAndVerify(asset, destinationDirectory, { signal: callerSignal } = {}) {
    if (!asset || typeof asset !== 'object' || !allowedAssets.has(asset.name)
        || typeof asset.sha256 !== 'string' || !/^[a-f\d]{64}$/iu.test(asset.sha256)
        || typeof destinationDirectory !== 'string' || !destinationDirectory.trim()) throw new TypeError('KoboldCpp download target is invalid.');
    if (callerSignal !== undefined && typeof callerSignal.addEventListener !== 'function') throw new TypeError('KoboldCpp download abort signal is invalid.');
    const sourceUrl = trustedUrl(asset.url, new Set(['github.com']));
    if (!sourceUrl.pathname.startsWith('/LostRuins/koboldcpp/releases/download/') || sourceUrl.search) throw new TypeError('KoboldCpp download must use an official release asset URL.');
    const directory = pathApi.resolve(destinationDirectory);
    await ensureRealDirectory(directory, pathsEqual, pathApi);
    const id = createTemporaryId();
    if (typeof id !== 'string' || !/^[a-f\d-]{16,64}$/iu.test(id)) throw new TypeError('KoboldCpp staging identifier is invalid.');
    const stagePath = pathApi.join(directory, `.${asset.name}.${id}.download`);
    if (pathApi.dirname(stagePath) !== directory || pathApi.basename(stagePath) !== `.${asset.name}.${id}.download`) throw new TypeError('KoboldCpp staging path escaped its install directory.');
    const writer = await createStageWriter(directory, asset.name, id);
    if (!writer || typeof writer.write !== 'function' || typeof writer.close !== 'function' || typeof writer.abort !== 'function') {
      throw new TypeError('KoboldCpp staging writer is incomplete.');
    }
    try {
      const signal = callerSignal ? AbortSignal.any([callerSignal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs);
      let url = sourceUrl; let response;
      for (let count = 0; count <= 5; count += 1) {
        response = await fetchImpl(url.href, { method: 'GET', headers: { accept: 'application/octet-stream', 'user-agent': 'Ataraxia' },
          redirect: 'manual', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal });
        if (!response || typeof response.status !== 'number' || typeof response.headers?.get !== 'function') throw new TypeError('KoboldCpp download returned an invalid response.');
        if (!redirects.has(response.status)) break;
        const location = response.headers.get('location'); await response.body?.cancel();
        if (!location || count === 5) throw new Error('KoboldCpp download exceeded the official redirect limit.');
        url = trustedUrl(new URL(location, url).href, releaseHosts);
      }
      if (redirects.has(response.status)) throw new Error('KoboldCpp download exceeded the official redirect limit.');
      if (!response.ok || !response.body?.getReader) { await response.body?.cancel(); throw new Error(`KoboldCpp download returned HTTP ${response.status} or no binary stream.`); }
      const declaredLength = response.headers.get('content-length');
      if (declaredLength !== null && /^\d+$/u.test(declaredLength) && Number(declaredLength) > maxBytes) {
        await response.body.cancel(); throw new RangeError('KoboldCpp binary exceeds its configured size limit.');
      }
      const reader = response.body.getReader(); const hash = createHash('sha256'); let total = 0;
      try {
        while (true) {
          const { done, value } = await reader.read(); if (done) break;
          const chunk = Buffer.from(value); total += chunk.length;
          if (total > maxBytes) throw new RangeError('KoboldCpp binary exceeds its configured size limit.');
          hash.update(chunk); await writer.write(chunk);
        }
      } catch (error) { await reader.cancel().catch(() => {}); throw error; }
      finally { reader.releaseLock(); }
      await writer.close();
      const digest = hash.digest('hex');
      if (digest !== asset.sha256.toLowerCase()) throw new Error('KoboldCpp binary did not match the published SHA-256 checksum.');
      await installStage(directory, asset.name, id, 0o755);
      return digest;
    } catch (error) {
      try { await writer.abort(); } catch {}
      throw error;
    } finally {
      await removeStage(directory, asset.name, id);
    }
  };
}
