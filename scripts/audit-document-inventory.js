import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, lstat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const canonicalGroups = [
  ['指示', ['AGENTS.md'], null],
  ['利用案内', ['README.md', 'tests/README.md', 'tests-node/EVIDENCE_RETENTION.md'], null],
  ['資料索引', ['docs/README.md'], null],
  ['製品要求', ['docs/REQUIREMENTS.md'], null],
  ['機能説明', ['docs/SPECIFICATION.md'], null],
  ['設計方針', ['docs/DESIGN_PRINCIPLES.md'], null],
  ['開発計画', ['docs/DEVELOPMENT_PLAN.md'], null],
  ['実施履歴', ['docs/DEVELOPMENT_EXECUTION_HISTORY.md', 'docs/NODEJS_MIGRATION_HISTORY.md',
    'docs/CORE_RELIABILITY_HISTORY.md', 'docs/ELECTRON_GUI_IMPROVEMENT_HISTORY.md',
    'docs/GUI_OPERATION_VERIFICATION_HISTORY.md', 'docs/LOCAL_AGENT_FRONTEND_HISTORY.md'], null],
  ['移行台帳', ['docs/NODEJS_MIGRATION_TRACEABILITY.md'], null],
  ['検証説明', ['docs/GUI_OPERATION_VERIFICATION.md'], null],
  ['検証対応表', ['docs/TEST_BOUNDARY_COVERAGE.md'], null],
  ['GUI設計説明', ['docs/UI_DYNAMIC_MENU_CONTRACTS.md'], null],
  ['監査記録', ['docs/UI_DESIGN_AUDIT.json'], null],
  ['開発知見', ['docs/ENGINEERING_KNOWLEDGE.md'], null],
  ['課題記録', ['docs/ISSUES.md', 'docs/COMMAND_EXECUTION_BLOCKS.md', 'docs/STARTUP_FAILURE_REPORT.md'], null],
  ['設計資料', ['docs/ARCHITECTURE_REDESIGN.md'], null],
  ['調査資料', ['docs/LOCAL_AGENT_FRONTEND_RESEARCH.md', 'docs/LOCAL_AGENT_FRONTEND_RESEARCH_NON_ST.md', 'docs/LOCAL_AGENT_RUNTIME_RESEARCH.md',
    'docs/RAG_RETRIEVAL_REVIEW.md', 'docs/VISIBLE_TEST_PERMISSIONS.md', 'tests/data/core-review-candidates/replacement-review-notes-2026-12.md'], null],
  ['権利表示', ['docs/THIRD_PARTY_NOTICES.md'], null],
  ['実行設定', ['.github/workflows/node-platform-tests.yml', '.github/workflows/ui-design-audit.yml'], null],
];

export function classifyDocument(file) {
  const skill = /^\.agents\/skills\/(ataraxia-(?:gui|verify|docs|resume))\/(SKILL\.md|references\/[\w-]+\.md)$/u.exec(file);
  if (skill) {
    const canonical = `.agents/skills/${skill[1]}/SKILL.md`;
    return { responsibility: skill[2] === 'SKILL.md' ? 'スキル指示' : 'スキル参照', canonical, machineReadable: false };
  }
  const group = canonicalGroups.find(([, files]) => files.includes(file));
  if (group) return { responsibility: group[0], canonical: group[2] ?? file, machineReadable: !file.endsWith('.md') };
  if (/^docs\/tasks\/\d{4}-\d{2}-\d{2}-.+\.md$/u.test(file)) {
    return { responsibility: '作業履歴', canonical: 'docs/DEVELOPMENT_EXECUTION_HISTORY.md', machineReadable: false };
  }
  return null;
}

export function collectDocumentReferences(source, content) {
  const references = new Set();
  const add = (target) => {
    const normalized = path.posix.normalize(target.replaceAll('\\', '/'));
    if (!normalized.startsWith('../') && !normalized.startsWith('/') && normalized !== source) references.add(normalized);
  };
  for (const match of content.matchAll(/\[[^\]\n]*\]\(([^\s)]+)\)/gu)) {
    const target = match[1].split('#')[0];
    if (target && !/^(?:[a-z]+:|\/)/iu.test(target)) add(path.posix.join(path.posix.dirname(source), target));
  }
  for (const match of content.matchAll(/`((?:docs|tests|tests-node|scripts|src|\.github|\.agents)\/[\w./-]+\.(?:md|json|ya?ml))`/gu)) add(match[1]);
  return [...references].sort();
}

export function createDocumentInventory(entries, sources = entries) {
  const hash = (text) => createHash('sha256').update(text.replaceAll('\r\n', '\n')).digest('hex');
  const documents = entries.map(({ path: file, content, tracked, modifiedAt, changed }) => ({
    path: file, tracked, modifiedAt, ...(changed === undefined ? {} : { changed }), sha256: hash(content), ...classifyDocument(file),
    referencedBy: [], duplicateCandidates: [],
  })).sort((a, b) => a.path.localeCompare(b.path, 'en'));
  const byPath = new Map(documents.map((document) => [document.path, document]));
  for (const source of sources) {
    for (const target of collectDocumentReferences(source.path, source.content)) {
      byPath.get(target)?.referencedBy.push(source.path);
    }
  }
  for (const document of documents) {
    document.referencedBy = [...new Set(document.referencedBy)].sort();
    document.duplicateCandidates = documents.filter((other) => other !== document && other.sha256 === document.sha256)
      .map((other) => other.path);
  }
  return { schemaVersion: 1, unclassified: documents.filter((document) => !document.canonical).map((document) => document.path),
    documents };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length && !(args.length === 1 && args[0] === '--check')) throw new TypeError('引数は --check のみ指定できます。');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const gitFiles = (...args) => execFileSync('git', ['ls-files', '-z', ...args], { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
    .split('\0').filter(Boolean);
  const tracked = new Set(gitFiles('--cached'));
  const changed = new Set(execFileSync('git', ['diff', '--name-only', '-z', 'HEAD'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean));
  const removed = new Set(execFileSync('git', ['diff', '--name-only', '--diff-filter=D', '-z', 'HEAD'],
    { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean));
  const files = [...new Set([...tracked, ...gitFiles('--others', '--exclude-standard')])];
  const entries = [];
  const sources = [];
  const uninspected = [];
  for (const file of files) {
    if (removed.has(file)) continue;
    if (/^(?:projects|runtime|dist|node_modules)\//u.test(file)) continue;
    if (!/\.(?:md|json|ya?ml|ps1|js|mjs|cs|ts|xaml)$/iu.test(file) || file === 'docs/DOCUMENT_INVENTORY.json') continue;
    const full = path.join(root, file);
    const isDocument = file.endsWith('.md') || /^docs\/.*\.json$/iu.test(file) || /^\.github\/workflows\/.*\.ya?ml$/iu.test(file);
    let info;
    try { info = await lstat(full); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      if (isDocument) uninspected.push({ path: file, reason: '作業ツリーに存在しない' });
      continue;
    }
    if (!info.isFile() || info.size > 2 * 1024 * 1024) {
      if (isDocument) uninspected.push({ path: file, reason: '通常ファイル以外または読取上限超過' });
      continue;
    }
    const content = await readFile(full, 'utf8');
    const source = { path: file, content };
    sources.push(source);
    if (isDocument) {
      entries.push({ ...source, tracked: tracked.has(file), changed: !tracked.has(file) || changed.has(file), modifiedAt: info.mtime.toISOString() });
    }
  }
  const report = { ...createDocumentInventory(entries, sources), uninspected,
    scope: 'Git追跡・未追跡のMarkdown、docsのJSON、ワークフローYAML。生成棚卸し自身、無視対象、依存物、ユーザーデータは除外。',
    referenceLimits: '相対Markdownリンクとバッククォート内の明示パスを集計。動的参照・意味的重複は読取レビューが必要。更新時刻は走査時のファイル時刻。' };
  if (!args.includes('--check')) await writeFile(path.join(root, 'docs/DOCUMENT_INVENTORY.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ documents: report.documents.length, unclassified: report.unclassified, uninspected }));
  if (report.unclassified.length || uninspected.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main();
