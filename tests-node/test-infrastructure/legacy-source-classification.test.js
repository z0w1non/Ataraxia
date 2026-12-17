import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectNodeTestSuitesForChangedPaths } from '../node-test-suite-selection.js';
import { collectCssAssetReferences, collectHtmlAssetReferences, collectRelativeModuleSpecifiers,
  collectJsonPathReferences, collectJsonExistingFileReferences, findNonLiteralModuleLoads, resolveLocalAssetPath,
  resolveLocalModulePath, findRuntimeLoaderBoundaries, collectRuntimeGlobalBoundaries, collectChildProcessImports, collectFileSystemImports,
  collectNetworkBoundaries } from './source-dependency-audit.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('ファイルシステム境界をimport形式ごとに検出する', () => {
  assert.deepEqual(collectFileSystemImports(`import { readFile } from 'node:fs/promises';
    const fs = require('fs'); await import('node:fs'); export { stat } from 'fs/promises';`),
  ['import', 'require', 'dynamic-import', 're-export']);
  assert.deepEqual(collectFileSystemImports("import 'node:path'; const label = 'fs';"), []);
  assert.throws(() => collectFileSystemImports(null), TypeError);
});

test('通信境界はNode組込みと注入用fetchを検出する', () => {
  assert.deepEqual(collectNetworkBoundaries(`import https from 'node:https';
    const dns = require('dns/promises'); const request = globalThis.fetch;`), ['https', 'dns', 'fetch']);
  assert.deepEqual(collectNetworkBoundaries("import 'node:path'; const text = 'https';"), []);
  assert.throws(() => collectNetworkBoundaries(null), TypeError);
});

test('子プロセス境界の静的・動的importとrequireを抽出する', () => {
  assert.deepEqual(collectChildProcessImports(`import { spawn as launch } from 'node:child_process';
    const child = require('child_process'); await import('node:child_process');
    import { readFile } from 'node:fs'; const text = 'child_process';`), ['import', 'require', 'dynamic-import']);
  assert.deepEqual(collectChildProcessImports("// child_process is a builtin\nimport 'node:fs';"), []);
  assert.deepEqual(collectChildProcessImports("export { spawn } from 'node:child_process';"), ['re-export']);
  assert.throws(() => collectChildProcessImports(null), TypeError);
});

test('製品と配布スクリプトの子プロセス境界は検証先を明示する', async () => {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '--', 'src', 'scripts'],
    { cwd: repositoryRoot, encoding: 'utf8' }).split(/\r?\n/u).filter((file) => /\.(?:js|cjs|mjs)$/u.test(file));
  const found = [];
  for (const file of files) {
    if (collectChildProcessImports(await readFile(path.join(repositoryRoot, file), 'utf8')).length) found.push(file);
  }
  const owners = [
    ['scripts/ensure-electron-windows-sandbox-access.js', 'tests-node/platform/electron-windows-sandbox-access.test.js', 'Windows Electron install grants AppContainer read and execute access to its runtime directory'],
    ['scripts/package-electron.js', 'tests-node/platform/electron-packaging.test.js', 'the desktop package command checks its release target before filesystem changes and CI marks ephemeral builds'],
    ['src/platform/koboldcpp-process-port.js', 'tests-node/platform/koboldcpp-process-port.test.js', 'KoboldCpp process adapter uses executable plus argument array with no shell'],
    ['src/platform/mcp-stdio-process-port.js', 'tests-node/platform/mcp-stdio-process-port.test.js', 'starts MCP process without a shell and passes only fixed plus explicitly selected environment values'],
    ['src/platform/node-process-runner.js', 'tests-node/platform/node-process-runner.test.js', 'runs an approved command without a shell in the assigned workspace and bounds sanitized output'],
    ['src/platform/process-tree-termination.js', 'tests-node/platform/process-tree-termination.test.js', 'uses Windows taskkill tree mode and falls back to the child handle'],
  ];
  assert.deepEqual(found.sort(), owners.map(([file]) => file).sort(), '新しいプロセス境界は責務と検証先を分類する');
  for (const [file, testFile, title] of owners) {
    assert.ok((await readFile(path.join(repositoryRoot, testFile), 'utf8')).includes(title), `${file} の検証先が必要です`);
  }
});

test('ファイルシステム境界はAdapterと入口に限定し検証先を明示する', async () => {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '--', 'src', 'scripts'],
    { cwd: repositoryRoot, encoding: 'utf8' }).split(/\r?\n/u).filter((file) => /\.(?:js|cjs|mjs)$/u.test(file));
  const found = [];
  for (const file of files) {
    if (collectFileSystemImports(await readFile(path.join(repositoryRoot, file), 'utf8')).length) found.push(file);
  }
  assert.deepEqual(found.filter((file) => /^src\/(?:domain|application)\//u.test(file)), [],
    'DomainとApplicationはファイルシステムをPort経由で利用する');
  const owners = [
    ['scripts/ataraxia-cli.js', 'application/cli-session-integration', 'Node CLI creates a real project/session through existing stores and preserves the task contract'],
    ['scripts/diagnose-workflow.js', 'electron/package-entrypoint', 'packaged workflow diagnosis writes a private-data-free report and reveals it without loading the GUI'],
    ['scripts/measure-core-workflow-benchmark.js', 'domain/core-workflow-benchmark-cli', 'Node Core benchmark CLIは監査可能な86ケースJSONを出力する'],
    ['scripts/measure-security-review-benchmark.js', 'domain/security-review-benchmark-cli', 'セキュリティ採点CLIは欠落ケースと不正JSONを失敗として報告する'],
    ['scripts/package-electron.js', 'platform/electron-packaging', 'the desktop package command checks its release target before filesystem changes and CI marks ephemeral builds'],
    ['src/composition/node-agent-runtime.js', 'composition/agent-workflow-runtime', 'composes the shared Session workflow with stored prompts, model preset, workspace and diagnostics'],
    ['src/electron/bootstrap.js', 'electron/bootstrap-runtime', 'records an uncaught Main exception without installing a handler that suppresses Node termination'],
    ['src/electron/gui-smoke-mcp-bearer.js', 'electron/gui-smoke-mcp-bearer', 'MCP認証情報の保存と削除は表示版と非表示版で共有し暗号化も確認する'],
    ['src/electron/gui-smoke-mcp-oauth.js', 'electron/gui-smoke-mcp-oauth', 'OAuth取消・接続・切断の操作契約を表示版と非表示版で検証する'],
    ['src/electron/main.js', 'electron/gui-smoke-evidence-contract', 'GUI cold-start smoke は実再起動の引数保持と終了確認を要求する'],
    ['src/electron/single-instance-lock.js', 'electron/single-instance-lock', 'requests the Electron instance lock during ordinary startup'],
    ['src/platform/diagnostic-bundle.js', 'platform/diagnostic-bundle', '統合JSONLだけをSHA-256一覧付きZIPへ回収する'],
    ['src/platform/diagnostic-logger.js', 'platform/diagnostic-logger', 'every diagnostic event uses the unified JSONL filename'],
    ['src/platform/early-startup-failure-log.js', 'platform/early-startup-failure-log', 'writes bounded bootstrap failure details beneath the Windows local application data root'],
    ['src/platform/koboldcpp-download-port.js', 'platform/koboldcpp-download-port', 'streams an official release response into a staging writer, hashes it, applies executable mode and atomically installs'],
    ['src/platform/legacy-project-copy.js', 'platform/legacy-project-scanner', 'preserves POSIX filenames containing backslashes during scan and copy'],
    ['src/platform/legacy-project-scanner.js', 'platform/legacy-project-scanner', 'scans legacy project trees without changing them and produces deterministic aggregate hashes'],
    ['src/platform/model-file-system-adapter.js', 'platform/model-file-system-adapter', 'model filesystem adapter lists supported files recursively, sorts paths, and skips symbolic links'],
    ['src/platform/node-file-system-adapter.js', 'platform/node-file-system-adapter', 'session directory deletion is restricted to valid direct children and refuses active markers'],
    ['src/platform/node-project-mutation-lock.js', 'platform/node-project-mutation-lock', 'リンクまたは通常ファイルのProjectルートにはロックを作成しない'],
  ];
  assert.deepEqual(found.sort(), owners.map(([file]) => file).sort(), '新しいI/O境界は責務と検証先を分類する');
  for (const [file, testFile, title] of owners) {
    assert.ok((await readFile(path.join(repositoryRoot, `tests-node/${testFile}.test.js`), 'utf8')).includes(title),
      `${file} の検証先が必要です`);
  }
});

test('通信境界はAdapterに限定し拒否・上限・取消の検証先を明示する', async () => {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '--', 'src', 'scripts'],
    { cwd: repositoryRoot, encoding: 'utf8' }).split(/\r?\n/u).filter((file) => /\.(?:js|cjs|mjs)$/u.test(file));
  const found = [];
  for (const file of files) {
    const boundaries = collectNetworkBoundaries(await readFile(path.join(repositoryRoot, file), 'utf8'));
    if (boundaries.length) found.push([file, boundaries]);
  }
  assert.deepEqual(found.filter(([file]) => /^src\/(?:domain|application)\//u.test(file)), [],
    'DomainとApplicationは通信Portを経由する');
  const owners = [
    ['audio-transcription-http-port', ['fetch'], 'rejects remote endpoints, redirects, invalid JSON and oversized responses before accepting a transcript'],
    ['completion-http-adapter', ['fetch'], 'rejects unsafe server and endpoint values before invoking fetch'],
    ['koboldcpp-download-port', ['fetch'], 'follows only bounded HTTPS GitHub release redirects and rejects unsafe destinations before I/O'],
    ['koboldcpp-process-port', ['fetch'], 'KoboldCpp process adapter uses executable plus argument array with no shell'],
    ['koboldcpp-release-http-port', ['fetch'], 'reads only the fixed official latest-release endpoint with bounded unauthenticated JSON semantics'],
    ['local-model-diagnostic-adapter', ['fetch'], 'rejects remote hosts and invalid or excessive diagnostic responses'],
    ['local-model-token-count-adapter', ['fetch'], 'counts message prompts with the configured local tokenizer contract'],
    ['mcp-http-fetch-port', ['fetch'], 'rejects invalid sessions, notification IDs, request size, and a pre-aborted operation before fetch'],
    ['mcp-oauth-fetch-port', ['fetch'], 'rejects redirect, oversized response and non-HTTPS external endpoint'],
    ['mcp-oauth-loopback-listener', ['http'], 'rejects unsupported bind addresses and aborts a pending wait when stopped'],
    ['openapi-http-port', ['fetch'], 'rejects malformed requests and request bounds before calling fetch'],
    ['web-research-http-port', ['https', 'dns', 'net', 'fetch'], 'rejects mixed private DNS answers, redirects, and oversized responses'],
    ['workspace-embedding-port', ['fetch'], 'rejects remote profile, invalid vectors, and overlong input without fallback'],
  ];
  assert.deepEqual(found.sort(([left], [right]) => left.localeCompare(right)),
    owners.map(([name, boundaries]) => [`src/platform/${name}.js`, boundaries])
      .sort(([left], [right]) => left.localeCompare(right)), '新しい通信境界は検証先を分類する');
  for (const [name, , title] of owners) {
    const source = await readFile(path.join(repositoryRoot, `tests-node/platform/${name}.test.js`), 'utf8');
    assert.ok(source.includes(title), `${name} の検証先が必要です`);
  }
});

async function listPowerShellSources(directory, relativeDirectory = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const paths = [];
  for (const entry of entries) {
    const relativePath = relativeDirectory ? `${relativeDirectory}/${entry.name}` : entry.name;
    if (entry.isDirectory()) paths.push(...await listPowerShellSources(path.join(directory, entry.name), relativePath));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.ps1')) paths.push(`scripts/${relativePath}`);
  }
  return paths;
}

test('合成音声生成はUTF-8 BOM付きで固定発話をメモリ内に出力する', async () => {
  const bytes = await readFile(path.join(repositoryRoot, 'scripts/New-AtaraxiaSyntheticSpeech.ps1'));
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const source = bytes.toString('utf8');
  assert.match(source, /SetOutputToWaveStream\(\$wave\)/u);
  assert.match(source, /Speak\('Turn left at the next street\.'\)/u);
  assert.doesNotMatch(source, /WriteAllText|WriteAllBytes|Set-Content|Out-File/u);
});

test('PowerShell source files are assigned to a legacy verification suite', async () => {
  const catalog = JSON.parse(await readFile(path.join(repositoryRoot, 'tests/test-suites.json'), 'utf8'));
  const startupSuite = catalog.suites.find((suite) => suite.id === 'startup');
  assert.ok(startupSuite?.source_paths.includes('assets/branding')
    && startupSuite.source_paths.includes('assets/splash'),
  '旧GUIで利用するbrandingとsplash資産はlegacy startup suiteが所有してください');
  const declared = catalog.suites.flatMap((suite) => suite.source_paths ?? []);
  const directoryRoots = [];
  for (const sourcePath of declared) {
    try {
      if ((await stat(path.join(repositoryRoot, sourcePath))).isDirectory()) directoryRoots.push(sourcePath.replace(/\\/gu, '/'));
    } catch {}
  }
  const powershellSources = await listPowerShellSources(path.join(repositoryRoot, 'scripts'));
  const nodeOwnedSources = ['scripts/Get-AtaraxiaProcessToken.ps1', 'scripts/Invoke-NativePickerSmokeAction.ps1',
    'scripts/New-AtaraxiaSyntheticSpeech.ps1'];
  const unassigned = powershellSources.filter((sourcePath) => !nodeOwnedSources.includes(sourcePath) && !declared.includes(sourcePath)
    && !directoryRoots.some((root) => sourcePath.startsWith(`${root}/`)));
  assert.deepEqual(unassigned, [], 'every PowerShell source must select its owning legacy suite when changed');
  const nodeCatalog = JSON.parse(await readFile(path.join(repositoryRoot, 'tests-node/test-suites.json'), 'utf8'));
  for (const sourcePath of nodeOwnedSources) {
      assert.deepEqual(selectNodeTestSuitesForChangedPaths({ catalog: nodeCatalog, repositoryRoot, changedPaths: [sourcePath] }),
        [sourcePath.includes('SyntheticSpeech') || sourcePath.includes('NativePicker') ? 'test-infrastructure' : 'gui-crosscutting'],
        'Node検証専用のPowerShell補助は明示的なNode suiteを持つ');
  }
  const nodeOwners = powershellSources.filter((sourcePath) => !nodeOwnedSources.includes(sourcePath)).flatMap((sourcePath) =>
    selectNodeTestSuitesForChangedPaths({ catalog: nodeCatalog, repositoryRoot, changedPaths: [sourcePath] }));
  assert.deepEqual(nodeOwners, [], 'PowerShell-only changes are owned by the legacy suite, not Node test selection');

  const legacyOnlyPaths = [
    'assets/role-icons',
    'configs/gui-dialog-contracts.json',
    'scripts/lmstudio-tokenizer-bridge.mjs',
    'scripts/presentation/AtaraxiaSplash.xaml',
    'scripts/presentation/AtaraxiaWindow.xaml',
  ];
  const unassignedLegacyPaths = legacyOnlyPaths.filter((sourcePath) => !declared.includes(sourcePath)
    && !directoryRoots.some((root) => sourcePath.startsWith(`${root}/`)));
  assert.deepEqual(unassignedLegacyPaths, [], 'legacy-only assets and entrypoints must retain explicit suite ownership');

  const nodeExclusions = nodeCatalog.suites.flatMap((suite) => suite.non_test_roots ?? []);
  const auditedLegacyPaths = ['scripts/presentation/AtaraxiaWindow.xaml'];
  for (const sourcePath of auditedLegacyPaths) {
    assert.deepEqual(selectNodeTestSuitesForChangedPaths({ catalog: nodeCatalog, repositoryRoot, changedPaths: [sourcePath] }),
      ['test-infrastructure'], '移行監査に使う旧資産はNode側の監査suiteも選択する');
  }
  const unclassifiedForNode = legacyOnlyPaths.filter((sourcePath) => !auditedLegacyPaths.includes(sourcePath) && !nodeExclusions.includes(sourcePath)
    && !nodeExclusions.some((root) => sourcePath.startsWith(`${root}/`)));
  assert.deepEqual(unclassifiedForNode, [], 'legacy-only source must be explicitly excluded from Node test selection');
});

test('static ESM依存を抽出し、相対import先を拡張子規則に従って解決する', () => {
  const source = `
    import value from './value.js';
    import './side-effect.js';
    export { item } from '../shared/item.js';
    const optional = await import('./optional.js');
    const legacy = require('./legacy.cjs');
    const ignored = await import(packageName);
    const external = await import('electron');
  `;
  assert.deepEqual(collectRelativeModuleSpecifiers(source), [
    './value.js', './side-effect.js', '../shared/item.js', './optional.js', './legacy.cjs',
  ]);
  assert.equal(resolveLocalModulePath('src/domain/current.js', './value.js', new Set([
    'src/domain/current.js', 'src/domain/value.js',
  ])), 'src/domain/value.js');
  assert.equal(resolveLocalModulePath('src/domain/current.js', '../shared/item', new Set([
    'src/domain/current.js', 'src/shared/item.js',
  ])), 'src/shared/item.js');
  assert.equal(resolveLocalModulePath('src/domain/current.js', './missing.js', new Set([
    'src/domain/current.js',
  ])), null);
});

test('実行時にspecifierを組み立てるmodule loaderを検出する', () => {
  const source = `
    await import('./literal.js');
    require('external-package');
    await import(modulePath + suffix);
    require(resolveAdapter);
  `;
  assert.deepEqual(findNonLiteralModuleLoads(source), [
    { loader: 'import', expression: 'modulePath + suffix' },
    { loader: 'require', expression: 'resolveAdapter' },
  ]);
});

test('実行時loaderとeval workerの境界を検出する', () => {
  assert.deepEqual(findRuntimeLoaderBoundaries("const load = createRequire(url); new Worker(source, { eval: true });"), [
    'createRequire', 'evalWorker',
  ]);
  assert.deepEqual(findRuntimeLoaderBoundaries("import { Worker } from 'node:worker_threads'; new Worker(file);"), []);
});

test('DomainとApplicationのruntime-global依存を検出し、現行sourceではPortの外に漏らさない', async () => {
  assert.deepEqual(collectRuntimeGlobalBoundaries('process.env.HOME; process.argv[1]; os.homedir(); performance.now();'), [
    'os.homedir', 'performance.now', 'process.argv', 'process.env',
  ]);
  assert.deepEqual(collectRuntimeGlobalBoundaries('Date.now(); new Date(); new Date(value);', { includeClock: true }), ['Date.now', 'new Date()']);
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '--', 'src/domain', 'src/application'],
    { cwd: repositoryRoot, encoding: 'utf8' }).split(/\r?\n/u).filter((file) => /\.(?:js|cjs|mjs)$/u.test(file));
  const violations = [];
  for (const file of files) {
    for (const boundary of collectRuntimeGlobalBoundaries(await readFile(path.join(repositoryRoot, file), 'utf8'))) {
      violations.push(`${file}:${boundary}`);
    }
  }
  assert.deepEqual(violations, [], 'Domain/Application runtime state must enter through explicit values and Ports');
});

test('製品と補助スクリプトの動的依存境界を明示的に分類する', async () => {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '--', 'src', 'scripts'],
    { cwd: repositoryRoot, encoding: 'utf8' }).split(/\r?\n/u).filter((file) => /\.(?:js|cjs|mjs)$/u.test(file));
  const boundaries = [];
  for (const file of files) {
    const source = await readFile(path.join(repositoryRoot, file), 'utf8');
    for (const boundary of findRuntimeLoaderBoundaries(source)) boundaries.push(`${file}:${boundary}`);
  }
  assert.deepEqual(boundaries.sort(), [
    'scripts/ensure-electron-windows-sandbox-access.js:createRequire',
    'scripts/lmstudio-tokenizer-bridge.mjs:createRequire',
    'src/platform/lmstudio-sdk-tokenizer-adapter.js:createRequire',
    'src/platform/node-command-regex-matcher.js:evalWorker',
  ], '新しい動的依存は実行条件と検証先を監査してから分類する');
  const sdk = await readFile(path.join(repositoryRoot, 'src/platform/lmstudio-sdk-tokenizer-adapter.js'), 'utf8');
  const bridge = await readFile(path.join(repositoryRoot, 'scripts/lmstudio-tokenizer-bridge.mjs'), 'utf8');
  assert.match(sdk, /ATARAXIA_LMSTUDIO_SDK_ROOT/u);
  assert.match(sdk, /loader\('@lmstudio\/sdk'\)/u);
  assert.match(bridge, /loadSdk\("@lmstudio\/sdk"\)/u);
});

test('HTMLとCSSの相対資産参照を抽出して解決する', () => {
  assert.deepEqual(collectHtmlAssetReferences('<link href="./styles.css"><script src="./view.js"></script><a href="#panel">x</a><img src="https://example.test/a.png">'), [
    './styles.css', './view.js',
  ]);
  assert.deepEqual(collectCssAssetReferences('.icon{mask:url("../../assets/icon.svg")} .remote{background:url(data:image/svg+xml,x)} .external{src:url(https://example.test/font.woff2)}'), [
    '../../assets/icon.svg',
  ]);
  assert.equal(resolveLocalAssetPath('src/electron/index.html', './styles.css', new Set([
    'src/electron/styles.css',
  ])), 'src/electron/styles.css');
  assert.equal(resolveLocalAssetPath('src/electron/styles.css', '../../assets/icon.svg', new Set([
    'assets/icon.svg',
  ])), 'assets/icon.svg');
  assert.equal(resolveLocalAssetPath('src/electron/styles.css', '../../assets/missing.svg', new Set([
    'assets/icon.svg',
  ])), null);
});

test('JSONの明示path項目から関連ファイル参照を抽出し、BOM付きJSONも解決する', () => {
  const source = '\uFEFF{"role_contracts_path":"role-contracts.json","nested":{"prompt_path":"./prompt.json"},"install_directory":"runtime/koboldcpp","paths":{"model_directory":"models"},"gui_working_directory":"Working directory","executable":"runtime/koboldcpp/koboldcpp.exe","api_path":"/v1/chat/completions","endpoint":"https://example.test/config.json","format":".png"}';
  assert.deepEqual(collectJsonPathReferences(source), ['role-contracts.json', './prompt.json', 'runtime/koboldcpp', 'models', 'runtime/koboldcpp/koboldcpp.exe']);
  const available = new Set(['configs/role-contracts.json', 'configs/prompt.json']);
  assert.equal(resolveLocalAssetPath('configs/config.defaults.json', 'role-contracts.json', available),
    'configs/role-contracts.json');
  assert.equal(resolveLocalAssetPath('configs/config.defaults.json', './prompt.json', available), 'configs/prompt.json');
});

test('拡張子のないJSON内ファイル参照も追跡済み資産から検出する', () => {
  const source = '{"role_contracts":"./role-contracts","prompt_file":"prompts/core"}';
  const available = new Set(['configs/role-contracts', 'configs/prompts/core']);
  assert.deepEqual(collectJsonExistingFileReferences(source, 'configs/config.defaults.json', available), [
    './role-contracts', 'prompts/core',
  ]);
  assert.deepEqual(collectJsonExistingFileReferences('{"label":"role-contracts"}', 'configs/config.defaults.json', available), [],
    'path/fileを示さない値は既存ファイル名と偶然一致しても参照扱いにしない');
});

test('全srcモジュールの静的依存が実在し、Nodeテストから到達またはfocused testへ明示対応する', async () => {
  const [nodeCatalog, testFiles] = await Promise.all([
    readFile(path.join(repositoryRoot, 'tests-node/test-suites.json'), 'utf8').then(JSON.parse),
    (async () => {
      const root = path.join(repositoryRoot, 'tests-node');
      const files = [];
      async function walk(directory, relative = '') {
        for (const entry of await readdir(path.join(root, relative), { withFileTypes: true })) {
          const candidate = path.posix.join(relative, entry.name);
          if (entry.isDirectory()) await walk(root, candidate);
          else if (entry.isFile() && candidate.endsWith('.test.js')) files.push(`tests-node/${candidate}`);
        }
      }
      await walk(root);
      return files;
    })(),
  ]);
  async function listJavaScriptFiles(directory, relative = '') {
    const files = [];
    for (const entry of await readdir(path.join(repositoryRoot, directory, relative), { withFileTypes: true })) {
      const candidate = path.posix.join(relative, entry.name);
      if (entry.isDirectory()) files.push(...await listJavaScriptFiles(directory, candidate));
      else if (entry.isFile() && /\.(?:js|cjs|mjs)$/u.test(entry.name)) files.push(path.posix.join(directory, candidate));
    }
    return files;
  }
  const sourceFiles = await listJavaScriptFiles('src');
  const sources = [...sourceFiles, ...await listJavaScriptFiles('tests-node'), ...await listJavaScriptFiles('scripts')];
  const sourceSet = new Set(sources);
  const dependencyGraph = new Map();
  for (const sourcePath of sources) {
    const contents = await readFile(path.join(repositoryRoot, sourcePath), 'utf8');
    if (sourcePath.startsWith('src/') || sourcePath.startsWith('scripts/')) {
      assert.deepEqual(findNonLiteralModuleLoads(contents), [], `${sourcePath} must keep module references statically auditable`);
    }
    const dependencies = [];
    for (const specifier of collectRelativeModuleSpecifiers(contents)) {
      const resolved = resolveLocalModulePath(sourcePath, specifier, sourceSet);
      if (!resolved) {
        assert.ok(sourcePath.startsWith('tests-node/'), `${sourcePath} references an unresolved relative module: ${specifier}`);
        continue;
      }
      dependencies.push(resolved);
    }
    dependencyGraph.set(sourcePath, dependencies);
  }
  const reached = new Set();
  const pending = [...testFiles];
  while (pending.length) {
    const sourcePath = pending.pop();
    if (reached.has(sourcePath)) continue;
    reached.add(sourcePath);
    pending.push(...(dependencyGraph.get(sourcePath) ?? []));
  }
  const mappedSources = new Set(nodeCatalog.suites.flatMap((suite) => (suite.source_tests ?? []).map(({ path: sourcePath }) => sourcePath)));
  const uncoveredSources = sourceFiles.filter((sourcePath) => !reached.has(sourcePath) && !mappedSources.has(sourcePath));
  assert.deepEqual(uncoveredSources, [], '静的importで到達できないentrypoint等には個別focused test mappingが必要');
});

test('追跡中HTML/CSSのローカル参照先が存在し、変更suiteが定義されている', async () => {
  const trackedFiles = execFileSync('git', ['ls-files'], { cwd: repositoryRoot, encoding: 'utf8' })
    .split(/\r?\n/u).filter(Boolean);
  const available = new Set(trackedFiles);
  const markupFiles = trackedFiles.filter((sourcePath) => /\.(?:html|css)$/iu.test(sourcePath));
  const catalog = JSON.parse(await readFile(path.join(repositoryRoot, 'tests-node/test-suites.json'), 'utf8'));
  assert.ok(markupFiles.length > 0, 'HTML/CSS資産の参照監査対象が必要です');
  for (const sourcePath of markupFiles) {
    const source = await readFile(path.join(repositoryRoot, sourcePath), 'utf8');
    const references = sourcePath.toLowerCase().endsWith('.html')
      ? collectHtmlAssetReferences(source) : collectCssAssetReferences(source);
    for (const reference of references) {
      assert.ok(resolveLocalAssetPath(sourcePath, reference, available),
        `${sourcePath} contains an unresolved local reference: ${reference}`);
    }
    if (sourcePath.startsWith('src/')) {
      assert.ok(selectNodeTestSuitesForChangedPaths({ catalog, repositoryRoot, changedPaths: [sourcePath] }).length,
        `${sourcePath} must select its owning product-contract suite`);
    }
  }
});

test('追跡中製品JSONのpath項目はローカル参照または設定固有の同梱fallbackへ分類する', async () => {
  const trackedFiles = execFileSync('git', ['ls-files', '--', 'src', 'configs', 'locales', 'data/default-user'], {
    cwd: repositoryRoot, encoding: 'utf8',
  }).split(/\r?\n/u).filter((sourcePath) => sourcePath.toLowerCase().endsWith('.json'));
  const available = new Set(execFileSync('git', ['ls-files'], { cwd: repositoryRoot, encoding: 'utf8' })
    .split(/\r?\n/u).filter(Boolean));
  assert.ok(trackedFiles.length > 0, '製品JSONの参照監査対象が必要です');
  let inspectedReferences = 0;
  let inspectedExistingFiles = 0;
  for (const sourcePath of trackedFiles) {
    const source = await readFile(path.join(repositoryRoot, sourcePath), 'utf8');
    const references = collectJsonPathReferences(source);
    const existingFileReferences = collectJsonExistingFileReferences(source, sourcePath, available);
    for (const reference of existingFileReferences) {
      inspectedExistingFiles += 1;
      assert.ok(resolveLocalAssetPath(sourcePath, reference, available),
        `${sourcePath} contains an unresolved JSON file reference: ${reference}`);
    }
    if (sourcePath === 'configs/config.defaults.json') {
      assert.deepEqual(references, ['role-contracts.json', 'workflow-settings.json', 'agent-harness.json',
        'runtime/koboldcpp', 'models', 'runtime/koboldcpp/koboldcpp.exe'],
        'default config paths, model directory, and executable target are explicitly classified');
      const defaults = JSON.parse(source);
      assert.equal(defaults.koboldcpp.paths.model_directory, 'models',
        'model directory is a runtime user-data location relative to config.json, not a bundled source asset');
      assert.equal(path.posix.normalize(defaults.koboldcpp.paths.executable),
        path.posix.join(defaults.koboldcpp.paths.install_directory, 'koboldcpp.exe'),
        'KoboldCpp executable is a runtime-installed target beneath its configured install directory');
      for (const bundledName of ['role-contracts.json', 'workflow-settings.json', 'agent-harness.json']) {
        assert.ok(available.has(`configs/${bundledName}`), `${bundledName} must have a bundled fallback`);
      }
      inspectedReferences += references.length;
      continue;
    }
    for (const reference of references) {
      inspectedReferences += 1;
      assert.ok(resolveLocalAssetPath(sourcePath, reference, available),
        `${sourcePath} contains an unresolved local path reference: ${reference}`);
    }
  }
  assert.ok(inspectedReferences > 0, '明示path項目の参照が検査される必要があります');
  assert.ok(inspectedExistingFiles > 0, '既存ファイルに解決するJSON file/path項目も検査される必要があります');
});
