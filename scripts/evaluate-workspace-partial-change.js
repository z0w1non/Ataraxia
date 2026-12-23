import { createHash } from 'node:crypto';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { createWorkspaceChangeAdapter } from '../src/platform/workspace-change-adapter.js';
import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';

const hash = (value) => createHash('sha256').update(value).digest('hex');

// 実ファイルを使わず、実際の変更アダプターで部分差分と全置換を比較する。
export function createMemoryWorkspace(initial) {
  const root = path.resolve('synthetic-partial-change-root');
  const files = new Map(Object.entries(initial).map(([name, value]) => [path.join(root, name), Buffer.from(value)]));
  const journals = new Map();
  let failTarget;
  const fileSystem = {
    async inspectPath(name) {
      if (name === root) return { isDirectory: true, isFile: false, isSymbolicLink: false, size: 0 };
      if (files.has(name) || journals.has(name)) return { isDirectory: false, isFile: true, isSymbolicLink: false,
        size: files.get(name)?.length ?? Buffer.byteLength(JSON.stringify(journals.get(name))) };
      return null;
    },
    async readBytes(name) { return Buffer.from(files.get(name)); },
    async hashFile(name) { return hash(files.get(name)); },
    async writeBytesAtomically(name, bytes) {
      if (name === failTarget) { failTarget = undefined; throw new Error('synthetic write failure'); }
      files.set(name, Buffer.from(bytes));
    },
    async deleteFile(name) { files.delete(name); journals.delete(name); },
    async ensureDirectory() {}, async listEntries() { return []; },
    async writeJsonAtomically(name, value) { journals.set(name, structuredClone(value)); },
    async readJson(name) { return structuredClone(journals.get(name)); },
  };
  const paths = { pathApi: createNodePathAdapter().pathApi, resolveWorkspaceFilePath: (base, name) => path.resolve(base, name),
    isWithinDirectory(base, target) { const relative = path.relative(base, target);
      return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative); } };
  return { root, files, journals, adapter: createWorkspaceChangeAdapter({ fileSystem, paths }),
    failOnce: (name) => { failTarget = path.join(root, name); } };
}

export async function evaluateWorkspacePartialChanges() {
  const lines = Array.from({ length: 200 }, (_, index) => `line ${index}`);
  const changed = [...lines]; changed[100] = 'updated line';
  const before = lines.join('\r\n');
  const after = changed.join('\r\n');
  const full = [{ op: 'replace', count: 0, lines: changed }];
  const partial = [{ op: 'retain', count: 100, lines: [] }, { op: 'delete', count: 0, lines: [lines[100]] },
    { op: 'insert', count: 0, lines: [changed[100]] }, { op: 'retain', count: 99, lines: [] }];
  const change = (name, operations) => ({ path: name, action: 'modify', base_hash: hash(before), operations });
  async function apply(operations) {
    const workspace = createMemoryWorkspace({ 'a.txt': before });
    const start = performance.now();
    const plan = await workspace.adapter.prepareChanges(workspace.root, [change('a.txt', operations)]);
    await workspace.adapter.commitChanges(workspace.root, plan);
    return { content: workspace.files.get(path.join(workspace.root, 'a.txt')).toString(),
      operation_bytes: Buffer.byteLength(JSON.stringify(operations)), elapsed_ms: performance.now() - start };
  }
  const whole = await apply(full), part = await apply(partial);
  const workspace = createMemoryWorkspace({ 'a.txt': before, 'b.txt': before });
  async function rejected(candidate, code) {
    try { await workspace.adapter.prepareChanges(workspace.root, [candidate]); return false; }
    catch (error) { return error.code === code; }
  }
  const conflict = await rejected({ ...change('a.txt', partial), base_hash: hash('stale') }, 'WORKSPACE_BASE_HASH_MISMATCH');
  const invalid = await rejected(change('a.txt', [{ op: 'delete', count: 0, lines: ['wrong'] }]), 'WORKSPACE_PATCH_INVALID');
  const plan = await workspace.adapter.prepareChanges(workspace.root, [change('a.txt', partial), change('b.txt', partial)]);
  workspace.failOnce('b.txt');
  let failed = false;
  try { await workspace.adapter.commitChanges(workspace.root, plan); } catch { failed = true; }
  const restored = ['a.txt', 'b.txt'].every((name) => workspace.files.get(path.join(workspace.root, name)).toString() === before);
  return { same_result: whole.content === after && part.content === after,
    full: { operation_bytes: whole.operation_bytes, elapsed_ms: whole.elapsed_ms },
    partial: { operation_bytes: part.operation_bytes, elapsed_ms: part.elapsed_ms }, conflict_rejected: conflict,
    invalid_rejected: invalid, rollback_restored: failed && restored && workspace.journals.size === 0,
    measured_generated_tokens: null, model_retries: null };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(`${JSON.stringify(await evaluateWorkspacePartialChanges())}\n`);
}
