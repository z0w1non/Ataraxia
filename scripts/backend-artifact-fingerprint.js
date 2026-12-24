import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open } from 'node:fs/promises';
import { isAbsolute, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const headerLimit = 65_536;
const validHash = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);

function checkHeader(header, format, final) {
  const invalid = () => { throw new TypeError('Artifact format is invalid.'); };
  if (format === 'gguf') {
    if (header.length < 8) { if (final) invalid(); return false; }
    if (header.toString('ascii', 0, 4) !== 'GGUF' || ![2, 3].includes(header.readUInt32LE(4))) invalid();
    return true;
  }
  if (format !== 'pe') invalid();
  if (header.length < 64) { if (final) invalid(); return false; }
  if (header.toString('ascii', 0, 2) !== 'MZ') invalid();
  const offset = header.readUInt32LE(60);
  if (offset < 64 || offset + 4 > headerLimit) invalid();
  if (header.length < offset + 4) { if (final) invalid(); return false; }
  if (!header.subarray(offset, offset + 4).equals(Buffer.from([0x50, 0x45, 0, 0]))) invalid();
  return true;
}

// ヘッダーを確認しながら全体を逐次計算し、モデルや実行物の内容は出力しない。
export async function fingerprintBackendArtifactStream(stream, format, { signal } = {}) {
  if (!['gguf', 'pe'].includes(format)) throw new TypeError('Artifact format is invalid.');
  const hash = createHash('sha256');
  const header = Buffer.alloc(headerLimit);
  let bytes = 0, headerBytes = 0, checked = false;
  for await (const chunk of stream) {
    signal?.throwIfAborted();
    if (!(chunk instanceof Uint8Array)) throw new TypeError('Artifact stream must contain bytes.');
    bytes += chunk.byteLength;
    if (!Number.isSafeInteger(bytes)) throw new RangeError('Artifact size is too large.');
    hash.update(chunk);
    if (!checked) {
      const count = Math.min(chunk.byteLength, headerLimit - headerBytes);
      header.set(chunk.subarray(0, count), headerBytes);
      headerBytes += count;
      checked = checkHeader(header.subarray(0, headerBytes), format, false);
    }
  }
  signal?.throwIfAborted();
  if (!checked) checkHeader(header.subarray(0, headerBytes), format, true);
  return { format, bytes, sha256: hash.digest('hex') };
}

export function sameBackendArtifactFileIdentity(a, b, platform = process.platform) {
  // Windowsのパス側statはdevを0で返すことがある。識別子が得られない場合は拒否する。
  const sameDevice = a.dev === b.dev || platform === 'win32' && (a.dev === 0n || b.dev === 0n);
  return a.isFile() && b.isFile() && !a.isSymbolicLink() && !b.isSymbolicLink() && sameDevice
    && a.ino !== 0n && a.ino === b.ino && a.size === b.size && a.mtimeNs === b.mtimeNs;
}

export async function fingerprintBackendArtifactFile(file, format, { signal } = {}) {
  if (typeof file !== 'string' || !isAbsolute(file)) throw new TypeError('An absolute artifact path is required.');
  signal?.throwIfAborted();
  const initial = await lstat(file, { bigint: true });
  if (!initial.isFile() || initial.isSymbolicLink()) throw new TypeError('Artifact must be a regular file.');
  const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const before = await handle.stat({ bigint: true });
    if (!sameBackendArtifactFileIdentity(initial, before)) throw new Error('Artifact changed before reading.');
    const result = await fingerprintBackendArtifactStream(handle.createReadStream({ autoClose: false }), format, { signal });
    const after = await handle.stat({ bigint: true }), current = await lstat(file, { bigint: true });
    if (!sameBackendArtifactFileIdentity(before, after) || !sameBackendArtifactFileIdentity(before, current)
        || BigInt(result.bytes) !== before.size) throw new Error('Artifact changed while reading.');
    return result;
  } finally { await handle.close(); }
}

export function compareBackendArtifactFingerprints(plan, evidence) {
  const expected = { model: ['gguf', plan?.model_sha256], koboldcpp: ['pe', plan?.servers?.koboldcpp?.sha256],
    llama_cpp: ['pe', plan?.servers?.llama_cpp?.sha256] };
  const entries = Object.entries(expected);
  if (entries.some(([key, [format, hash]]) => !validHash(hash) || !validHash(evidence?.[key]?.sha256)
      || evidence[key].format !== format || !Number.isSafeInteger(evidence[key].bytes) || evidence[key].bytes <= 0)) {
    return { status: 'unconfirmed' };
  }
  return { status: entries.every(([key, [, hash]]) => evidence[key].sha256 === hash) ? 'matched' : 'mismatch' };
}

// 明示された絶対パスだけを順に読み、パス自体は出力しない。
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const paths = process.argv.slice(2);
    if (paths.length !== 3) throw new TypeError('Three artifact paths are required.');
    const model = await fingerprintBackendArtifactFile(paths[0], 'gguf');
    const koboldcpp = await fingerprintBackendArtifactFile(paths[1], 'pe');
    const llama_cpp = await fingerprintBackendArtifactFile(paths[2], 'pe');
    process.stdout.write(JSON.stringify({ model, koboldcpp, llama_cpp }) + '\n');
  } catch {
    process.stderr.write('指紋を取得できませんでした。GGUFと2つのWindows実行物の絶対パスを確認してください。\n');
    process.exitCode = 2;
  }
}
