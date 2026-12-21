import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const owner = 'ataraxia-test-performance-v1';
const recordName = /^run-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.json$/u;

// 観測できない値は欠測とし、プロセスの累積値とシステム全体の値を分ける。
export function readResourceSnapshot() {
  const read = (fn) => { try { return fn(); } catch { return null; } };
  const usage = read(() => process.resourceUsage());
  return { cpu: read(() => process.cpuUsage()),
    io: usage ? { read: usage.fsRead, write: usage.fsWrite } : null,
    rss: read(() => process.memoryUsage().rss), free_memory: read(() => os.freemem()) };
}

export function summarizeResourceObservation(before, after) {
  const value = (number) => Number.isSafeInteger(number) && number >= 0 ? number : null;
  const delta = (a, b) => value(a) !== null && value(b) !== null && b >= a ? b - a : null;
  const user = delta(before?.cpu?.user, after?.cpu?.user);
  const system = delta(before?.cpu?.system, after?.cpu?.system);
  return { parent_cpu_us: user === null || system === null ? null : user + system,
    parent_fs_reads: delta(before?.io?.read, after?.io?.read),
    parent_fs_writes: delta(before?.io?.write, after?.io?.write),
    parent_rss_start_bytes: value(before?.rss), parent_rss_end_bytes: value(after?.rss),
    system_free_start_bytes: value(before?.free_memory), system_free_end_bytes: value(after?.free_memory) };
}

export function readSystemCpuTimes() {
  try {
    const cpus = os.cpus();
    if (!cpus.length) return null;
    return cpus.reduce((sum, { times }) => ({ idle: sum.idle + times.idle,
      total: sum.total + Object.values(times).reduce((a, b) => a + b, 0) }), { idle: 0, total: 0 });
  } catch { return null; }
}

export function performanceContext(suite, mode, environment = process.env) {
  return { suite, mode, node: process.version, platform: process.platform, arch: process.arch,
    execution_environment: environment.ATARAXIA_GUI_SANDBOX_GUEST === '1' ? 'windows-sandbox' : 'host',
    cpu_model: os.cpus()[0]?.model ?? null, logical_cpus: os.cpus().length, memory_bytes: os.totalmem(),
    cache_state: ['cold', 'warm'].includes(environment.ATARAXIA_TEST_CACHE_STATE)
      ? environment.ATARAXIA_TEST_CACHE_STATE : 'unknown' };
}

async function realDirectory(directory) {
  const info = await lstat(directory);
  if (!info.isDirectory() || info.isSymbolicLink() || (typeof info.attributes === 'number' && (info.attributes & 0x400))) {
    throw new Error('記録先が通常のディレクトリではありません。');
  }
  return realpath(directory);
}

export async function readPerformanceRecords(directory) {
  try { await realDirectory(directory); }
  catch (error) { if (error.code === 'ENOENT') return { records: [], invalid: 0 }; throw error; }
  const marker = path.join(directory, '.owner');
  const info = await lstat(marker);
  if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1 || await readFile(marker, 'utf8') !== owner) {
    throw new Error('記録先の所有マーカーが一致しません。');
  }
  const records = [];
  let invalid = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!recordName.test(entry.name) || !entry.isFile() || entry.isSymbolicLink()) continue;
    const target = path.join(directory, entry.name);
    try {
      const file = await lstat(target);
      if (!file.isFile() || file.isSymbolicLink() || file.nlink !== 1) { invalid++; continue; }
      const record = JSON.parse(await readFile(target, 'utf8'));
      if (record.owner !== owner || entry.name !== 'run-' + record.id + '.json'
          || record.schema_version !== 1 || !Number.isFinite(Date.parse(record.recorded_at))) { invalid++; continue; }
      records.push(record);
    } catch { invalid++; }
  }
  records.sort((a, b) => a.recorded_at.localeCompare(b.recorded_at) || a.id.localeCompare(b.id));
  return { records, invalid };
}

export async function writePerformanceRecord(root, record) {
  const runtime = path.join(root, 'runtime');
  try { await mkdir(runtime); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  const runtimeReal = await realDirectory(runtime);
  const directory = path.join(runtime, 'test-performance');
  let created = false;
  try { await mkdir(directory); created = true; }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  const directoryReal = await realDirectory(directory);
  if (path.relative(runtimeReal, directoryReal) !== 'test-performance') throw new Error('記録先が専用領域外です。');
  const marker = path.join(directory, '.owner');
  if (created) await writeFile(marker, owner, { flag: 'wx' });
  const markerInfo = await lstat(marker);
  if (!markerInfo.isFile() || markerInfo.isSymbolicLink() || markerInfo.nlink !== 1
      || await readFile(marker, 'utf8') !== owner) throw new Error('記録先の所有マーカーが一致しません。');
  const id = randomUUID();
  const entry = { ...record, owner, id };
  await writeFile(path.join(directory, 'run-' + id + '.json'), JSON.stringify(entry) + '\n', { flag: 'wx' });
  // 所有マーカーと内容が一致する通常ファイルだけを保持上限の対象にする。
  const candidates = (await readdir(directory, { withFileTypes: true }))
    .filter((item) => recordName.test(item.name) && item.isFile() && !item.isSymbolicLink());
  if (candidates.length <= 100) return id;
  const records = [];
  for (const item of candidates) {
    const target = path.join(directory, item.name);
    const info = await lstat(target);
    if (info.isFile() && !info.isSymbolicLink() && info.nlink === 1) records.push({ target, time: info.mtimeMs });
  }
  records.sort((a, b) => b.time - a.time || b.target.localeCompare(a.target));
  for (const { target } of records.slice(100)) {
    const info = await lstat(target);
    if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1) continue;
    let value;
    try { value = JSON.parse(await readFile(target, 'utf8')); } catch { continue; }
    if (value.owner === owner && value.schema_version === 1
        && path.basename(target) === 'run-' + value.id + '.json') await unlink(target);
  }
  return id;
}

export async function savePerformanceRecord(root, record) {
  try { return await writePerformanceRecord(root, record); }
  catch (error) {
    process.stderr.write('テスト時間の記録に失敗しました (' + (error.code ?? 'WRITE_FAILED') + ')。\n');
    return null;
  }
}
