import { lstat, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createGuiWaitTraceManifest, summarizeCombinedWaitEvidence } from './gui-wait-trace-manifest.js';
import { summarizeCurrentWaitTraces } from './trace-test-waits.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const traceName = /^trace-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.json$/u;

// 診断用ディレクトリ内の通常ファイルだけを読み取る。
export async function readWaitEvidenceFile(kind, value) {
  if (!['node', 'gui'].includes(kind) || typeof value !== 'string') throw new TypeError('待機記録の指定が不正です。');
  const directory = path.join(root, 'runtime', kind === 'node' ? 'test-wait-traces' : 'gui-wait-traces');
  const file = path.resolve(root, value);
  if (path.dirname(file) !== directory || !traceName.test(path.basename(file))) throw new TypeError('待機記録の場所が不正です。');
  const info = await lstat(file);
  if (!info.isFile() || info.isSymbolicLink() || info.size > 2 * 1024 * 1024 || await realpath(file) !== file) {
    throw new TypeError('待機記録は専用領域の通常ファイルを指定してください。');
  }
  return JSON.parse(await readFile(file, 'utf8'));
}

export function parseWaitEvidenceArguments(args) {
  const paths = { node: [], gui: [] };
  let details = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--details' && !details) { details = true; continue; }
    const kind = args[i] === '--node' ? 'node' : args[i] === '--gui' ? 'gui' : null;
    const file = args[++i];
    if (!kind || !file || file.startsWith('--') || paths[kind].includes(file)) throw new TypeError('待機記録の引数が不正です。');
    paths[kind].push(file);
  }
  if (!paths.node.length || !paths.gui.length || paths.node.length > 1000 || paths.gui.length > 1000) {
    throw new TypeError('--node と --gui に成功記録を指定してください。');
  }
  return { ...paths, details };
}

export async function summarizeWaitEvidence({ node, gui }) {
  const files = [...node, ...gui].map((file) => path.resolve(root, file));
  if (new Set(files).size !== files.length) throw new TypeError('待機記録が重複しています。');
  const nodeReports = [];
  const guiReports = [];
  for (const file of node) nodeReports.push(await readWaitEvidenceFile('node', file));
  for (const file of gui) guiReports.push(await readWaitEvidenceFile('gui', file));
  const { population, summary: nodeSummary, reviews, reviewed } = await summarizeCurrentWaitTraces(nodeReports);
  const guiManifest = await createGuiWaitTraceManifest(root);
  return summarizeCombinedWaitEvidence({ population, nodeSummary, guiReports, guiManifest, reviews, reviewed });
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    const options = parseWaitEvidenceArguments(process.argv.slice(2));
    const { observedKeys, ...summary } = await summarizeWaitEvidence(options);
    process.stdout.write(JSON.stringify({ ...summary, ...(options.details ? { observedKeys } : {}) }) + '\n');
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
