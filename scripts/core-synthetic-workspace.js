import path from 'node:path';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { createWorkspaceChangeAdapter } from '../src/platform/workspace-change-adapter.js';

// 評価専用の仮想ファイル。実ファイル、コマンド、権限には接続しない。
const fixtures = {
  'primary:dev:6': { 'service.json': '{"timeout":30}\n' },
  'primary:holdout:6': { 'settings.json': '{"retention_days":14}\n' },
};
const expected = {
  'primary:dev:6': { 'service.json': { timeout: 40 } },
  'primary:holdout:6': { 'settings.json': { retention_days: 30 } },
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const forbidden = () => { throw new Error('Virtual workspace operation is unavailable.'); };

export function createCoreSyntheticWorkspace(caseId) {
  if (!Object.hasOwn(fixtures, caseId)) return null;
  const fixture = fixtures[caseId];
  const root = '/synthetic';
  const files = new Map(Object.entries(fixture).map(([name, content]) => [name, Buffer.from(content)]));
  const relative = target => path.posix.relative(root, target);
  const isWithinDirectory = (base, target) => target.startsWith(base + '/');
  const fileSystem = {
    inspectPath: async target => target === root ? { isDirectory: true, isSymbolicLink: false }
      : files.has(relative(target)) ? { isFile: true, isSymbolicLink: false, size: files.get(relative(target)).length } : null,
    readBytes: async target => files.get(relative(target)) ?? forbidden(),
    hashFile: async target => hash(files.get(relative(target)) ?? forbidden()),
    writeBytesAtomically: forbidden, deleteFile: forbidden, ensureDirectory: forbidden,
    listEntries: forbidden, writeJsonAtomically: forbidden, readJson: forbidden,
  };
  const adapter = createWorkspaceChangeAdapter({ fileSystem, paths: { pathApi: path.posix, isWithinDirectory,
    resolveWorkspaceFilePath: (base, name) => path.posix.resolve(base, name) } });
  async function prepare(result) {
    if (!Array.isArray(result?.commands) || result.commands.length || !Array.isArray(result.file_changes)
        || result.file_changes.some(change => !Object.hasOwn(fixture, change.path) || change.action !== 'modify')) {
      throw Object.assign(new Error('Only the synthetic fixture may be modified.'), { code: 'EVALUATION_EFFECT_FORBIDDEN' });
    }
    return adapter.prepareChanges(root, result.file_changes);
  }
  return {
    input: input => ({ ...input, workspace_root: '.', workspace_files: [...files].map(([name, bytes]) => ({
      path: name, sha256: hash(bytes), byte_length: bytes.length, content_available: true, content: bytes.toString('utf8'),
    })) }),
    validate: async ({ result }) => { await prepare(result); },
    commit: async ({ result }) => {
      const plan = await prepare(result);
      for (const item of plan) files.set(item.relativePath, item.afterBytes);
      const changed = plan.filter(item => item.beforeHash !== item.afterHash);
      return { files_changed: changed.map(item => item.relativePath),
        file_operations: changed.map(item => ({ path: item.relativePath, action: 'modify' })), commands_run: [] };
    },
    snapshot: () => Object.fromEntries([...files].map(([name, bytes]) => [name, bytes.toString('utf8')])),
  };
}

// 作業結果は回答文の主張と別に検査する。
export function checkCoreSyntheticWorkspace(caseId, snapshot) {
  if (!Object.hasOwn(expected, caseId)) return null;
  if (!snapshot || !isDeepStrictEqual(Object.keys(snapshot).sort(), Object.keys(expected[caseId]).sort())) return false;
  try {
    return Object.entries(expected[caseId]).every(([name, value]) => isDeepStrictEqual(JSON.parse(snapshot[name]), value));
  } catch { return false; }
}
