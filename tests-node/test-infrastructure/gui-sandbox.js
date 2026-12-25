const guid = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/giu;
const escapeXml = (value) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');

export function isTransientSandboxReadError(error) {
  return ['ENOENT', 'EBUSY', 'EACCES'].includes(error?.code);
}

export const sandboxSourcePaths = Object.freeze(['src', 'scripts', 'tests-node', 'tests', 'config.json', 'locales',
  'assets', 'data/default-user', 'docs', 'licenses', 'launcher', '.agents', '.github', 'AGENTS.md',
  'README.md', '.gitignore', 'package.json', 'package-lock.json']);
// Gitが追跡しない空ディレクトリも資料のリンク検査に必要になる。
export const sandboxRequiredDirectories = Object.freeze(['launcher']);

export function resolveGuiSandboxCommand(name, args = []) {
  if (!Array.isArray(args) || args.some((arg) => typeof arg !== 'string')) throw new TypeError('GUI検証の引数が不正です。');
  if (['test:all:wsb', 'test:all:links:wsb'].includes(name) && args.length === 0) {
    return ['tests-node/run-test-and-prune.js', '--suite', 'all', '--partition',
      name === 'test:all:wsb' ? 'regular' : 'links'];
  }
  if (name === 'test:ui' || name === 'test:ui:changed') {
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--changed' || args[i] === '--prioritize') continue;
      if (args[i] !== '--changed-path' || !args[++i] || args[i].startsWith('-')) throw new TypeError('GUI検証の引数が不正です。');
    }
    return ['tests-node/run-ui-tests.js', ...(name === 'test:ui:changed' && !args.includes('--changed-path') ? ['--changed'] : []), ...args];
  }
  if (name === 'smoke:electron:hidden' && args.length === 1 && ['settings', 'project', 'conversation', 'media', 'knowledge'].includes(args[0])) {
    return ['tests-node/run-smoke-and-prune.js', 'run-electron-hidden-ui-smoke.js', args[0]];
  }
  if (name === 'test:profile:gui' && (args.length === 0 || (args.length === 1 && /^gui-[a-z0-9-]+$/u.test(args[0]))
      || (args.length === 2 && args[0] === '--suite' && /^gui-[a-z0-9-]+$/u.test(args[1])))) {
    return ['scripts/profile-gui-tests.js', ...args];
  }
  if (name === 'profile:ui-resources' && args.length === 1 && /^(?:[1-9]|1[0-9]|20)$/u.test(args[0])) {
    return ['scripts/profile-test-resources.js', 'ui', args[0]];
  }
  const commands = {
    'smoke:electron': ['tests-node/run-smoke-and-prune.js', 'run-electron-gui-smoke.js'],
    'smoke:electron:hidden': ['tests-node/run-smoke-and-prune.js', 'run-electron-hidden-ui-smoke.js'],
    'smoke:electron-runtime': ['tests-node/run-smoke-and-prune.js', 'run-electron-runtime-smoke.js'],
    'smoke:electron-safe-storage': ['tests-node/run-smoke-and-prune.js', 'run-electron-safe-storage-smoke.js'],
    'smoke:packaged-electron': ['tests-node/run-smoke-and-prune.js', 'run-packaged-electron-smoke.js'],
    'integration:native-picker': ['tests-node/run-isolated-integration.js', 'run-native-picker-smoke.js'],
    'integration:native-confirmation': ['tests-node/run-isolated-integration.js', 'run-native-picker-smoke.js', '--confirmation'],
  };
  if (!Object.hasOwn(commands, name) || args.length) throw new TypeError('GUI検証の入口または引数が不正です。');
  return commands[name];
}

export function buildSandboxConfiguration({ input, dependencies, output, git = null }) {
  if (![input, dependencies, output, ...(git ? [git] : [])].every((p) => typeof p === 'string' && /^[a-z]:\\/iu.test(p))) {
    throw new TypeError('Sandbox共有先には絶対パスが必要です。');
  }
  const mapping = (host, guest, readOnly) => `<MappedFolder><HostFolder>${escapeXml(host)}</HostFolder>`
    + `<SandboxFolder>${guest}</SandboxFolder><ReadOnly>${readOnly}</ReadOnly></MappedFolder>`;
  return '<Configuration><Networking>Disable</Networking><ClipboardRedirection>Disable</ClipboardRedirection>'
    + '<AudioInput>Disable</AudioInput><VideoInput>Disable</VideoInput><PrinterRedirection>Disable</PrinterRedirection>'
    + '<MappedFolders>' + mapping(input, 'C:\\AtaraxiaInput', true)
    + mapping(dependencies, 'C:\\AtaraxiaDependencies', true)
    + mapping(output, 'C:\\AtaraxiaOutput', false) + (git ? mapping(git, 'C:\\AtaraxiaGit', true) : '')
    + '</MappedFolders></Configuration>';
}

export function sandboxExecutionMode(name) {
  return ['smoke:electron', 'smoke:electron-runtime', 'smoke:packaged-electron',
    'integration:native-picker', 'integration:native-confirmation'].includes(name) ? 'minimized' : 'hidden';
}

export function buildSandboxExecArguments(id, mode = 'hidden') {
  if (typeof id !== 'string' || !new RegExp(`^${guid.source}$`, 'iu').test(id)) {
    throw new Error('Sandboxの識別子が不正です。');
  }
  if (!['hidden', 'minimized'].includes(mode)) throw new Error('Sandboxの実行方式が不正です。');
  return ['exec', '--id', id, '--run-as', mode === 'hidden' ? 'System' : 'ExistingLogin', '--raw', '--command',
    'cmd.exe /c powershell.exe -NoProfile -ExecutionPolicy Bypass -File C:\\AtaraxiaInput\\bootstrap.ps1 > C:\\AtaraxiaOutput\\bootstrap.log 2>&1'];
}

export function parseSandboxId(output) {
  const ids = String(output).match(guid) ?? [];
  if (ids.length !== 1) throw new Error('起動したSandboxの識別子を一意に取得できません。');
  return ids[0];
}

export function hasRunningSandbox(output) {
  const parsed = JSON.parse(String(output).replace(/^\uFEFF/u, ''));
  if (!Array.isArray(parsed?.WindowsSandboxEnvironments)) throw new Error('Sandbox一覧を確認できません。');
  return parsed.WindowsSandboxEnvironments.length > 0;
}

export function canCleanFailedSandboxLaunch(result) {
  if (result?.error || result?.status !== 0) return false;
  try { return !hasRunningSandbox(result.stdout); }
  catch { return false; }
}

export function describeSandboxStartFailure(result) {
  const exit = Number.isSafeInteger(result?.status) ? result.status : null;
  const unsigned = exit === null ? 0 : exit >>> 0;
  const match = String(result?.stderr ?? '').match(/\b0x[0-9a-f]{8}\b/iu);
  const hresult = unsigned >= 0x80000000 ? `0x${unsigned.toString(16).toUpperCase().padStart(8, '0')}`
    : match ? `0x${match[0].slice(2).toUpperCase()}` : null;
  const code = result?.error?.code;
  return { exit_code: exit, hresult, error_code: typeof code === 'string' && /^E[A-Z0-9_]{1,32}$/u.test(code) ? code : null };
}

export function describeSandboxProgress(stage) {
  const stages = { source: 'ソースをSandboxへコピー中です。', dependencies: '依存物をSandboxへコピー中です。',
    git: 'Sandboxの作業領域を準備中です。', testing: 'SandboxでGUI検証を実行中です。' };
  return Object.hasOwn(stages, stage) ? stages[stage] : null;
}

export function sandboxRunTimeout(name, args = []) {
  if (name !== 'profile:ui-resources') return 1_800_000;
  const count = Number(args[0]);
  if (!Number.isInteger(count) || count < 1 || count > 20) throw new TypeError('GUI計測回数が不正です。');
  return (count + 1) * 900_000 + 600_000;
}

export function selectSandboxPerformanceRecords(records) {
  if (!Array.isArray(records)) throw new TypeError('Sandbox性能記録が不正です。');
  return records.filter((record) => record?.schema_version === 1 && record.owner === 'ataraxia-test-performance-v1'
    && typeof record.id === 'string' && new RegExp(`^${guid.source}$`, 'iu').test(record.id)
    && Number.isFinite(Date.parse(record.recorded_at)) && record.context && typeof record.context.suite === 'string'
    && ['passed', 'failed', 'timeout', 'incomplete'].includes(record.status)
    && Number.isFinite(record.elapsed_ms) && record.elapsed_ms >= 0);
}

export function assertSandboxGuest(environment = process.env) {
  if (environment.ATARAXIA_GUI_SANDBOX_GUEST !== '1') throw new Error('Sandbox内でのみ性能記録を出力できます。');
}
