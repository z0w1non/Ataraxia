import { existsSync } from 'node:fs';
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
  collectNetworkBoundaries, collectElectronShellBoundaries } from './source-dependency-audit.js';
import { collectExternalModuleSpecifiers, packageNameForSpecifier, findRuntimeRequireCalls } from './source-dependency-audit.js';
import { createAuditInventory, createAuditSourceReader } from './audit-inventory.js';

test('静的監査のソースは同じ監査内で共有し次の監査では読み直す', async () => {
  let reads = 0;
  let source = 'first';
  const read = async () => { reads += 1; return source; };
  const snapshot = createAuditSourceReader(read);
  assert.equal(await snapshot('file'), 'first');
  source = 'second';
  assert.equal(await snapshot('file'), 'first');
  assert.equal(reads, 1);
  assert.equal(await createAuditSourceReader(read)('file'), 'second');
  assert.equal(reads, 2);
  const failing = createAuditSourceReader(async () => { throw new Error('読取失敗'); });
  await assert.rejects(failing('file'), /読取失敗/u);
});

test('静的監査の一覧は追跡状態とディレクトリ境界を保ち一度だけ取得する', () => {
  const calls = [];
  const inventory = createAuditInventory((includeUntracked) => {
    calls.push(includeUntracked);
    return includeUntracked ? ['src/a.js', 'src/domain/b.js', 'scripts/c.js', 'src-old/d.js']
      : ['src/a.js', 'scripts/c.js'];
  });
  assert.deepEqual(inventory({ prefixes: ['src'] }), ['src/a.js', 'src/domain/b.js']);
  assert.deepEqual(inventory({ prefixes: ['src/domain'] }), ['src/domain/b.js']);
  assert.deepEqual(inventory({ trackedOnly: true }), ['src/a.js', 'scripts/c.js']);
  assert.deepEqual(inventory(), ['src/a.js', 'src/domain/b.js', 'scripts/c.js', 'src-old/d.js']);
  assert.deepEqual(calls, [true, false]);
});

test('実行環境境界は角括弧による固定プロパティ参照も検出する', () => {
  const source = "process['env']; process[\"argv\"]; globalThis['fetch']; os['platform']();";
  assert.deepEqual(collectRuntimeGlobalBoundaries(source), ['globalThis.fetch', 'os.platform', 'process.argv', 'process.env']);
});

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const readAuditSource = createAuditSourceReader((file) => readFile(file, 'utf8'));
const auditInventory = createAuditInventory((includeUntracked) =>
  execFileSync('git', ['ls-files', ...(includeUntracked ? ['--cached', '--others', '--exclude-standard'] : [])],
    { cwd: repositoryRoot, encoding: 'utf8' }).split(/\r?\n/u).filter(Boolean));

test('評価スナップショットは所有マーカーと専用領域を検査する', async () => {
  const source = await readAuditSource(path.join(repositoryRoot, 'scripts/core-evaluation-snapshot.js'));
  assert.match(source, /runtime', 'evaluation-snapshots'/u);
  assert.match(source, /Snapshot ownership mismatch/u);
  assert.match(source, /await regularTree\(target/u);
  assert.match(source, /path.relative\(await realpath\(root\), await realpath\(target\)\) !== id/u);
});

test('配布依存の監査は静的・動的importとrequireのパッケージ名を識別する', () => {
  const source = `import x from 'proper-lockfile';\nexport { x } from '@scope/pkg/subpath';\nawait import('pdfjs-dist/legacy/build/pdf.mjs');\nrequire('node:fs'); require('./local.cjs');`;
  assert.deepEqual(collectExternalModuleSpecifiers(source), ['@scope/pkg/subpath', 'node:fs', 'pdfjs-dist/legacy/build/pdf.mjs', 'proper-lockfile']);
  assert.equal(packageNameForSpecifier('@scope/pkg/subpath'), '@scope/pkg');
  assert.equal(packageNameForSpecifier('pdfjs-dist/legacy/build/pdf.mjs'), 'pdfjs-dist');
  assert.equal(packageNameForSpecifier('node:fs'), null);
  assert.equal(packageNameForSpecifier('./local.cjs'), null);
  assert.throws(() => packageNameForSpecifier('node:missing'));
  assert.throws(() => packageNameForSpecifier('@scope'));
});

test('製品の直接パッケージ依存は配布用依存とロックに登録されている', async () => {
  const [manifest, lock] = await Promise.all(['package.json', 'package-lock.json']
    .map((file) => readAuditSource(path.join(repositoryRoot, file)).then(JSON.parse)));
  assert.deepEqual(lock.packages[''].dependencies, manifest.dependencies);
  const files = auditInventory({ prefixes: ['src'] })
    .filter((file) => /\.(?:js|cjs|mjs)$/u.test(file) && existsSync(path.join(repositoryRoot, file)));
  const failures = [];
  for (const file of files) {
    const source = await readAuditSource(path.join(repositoryRoot, file));
    for (const specifier of collectExternalModuleSpecifiers(source)) {
      const name = packageNameForSpecifier(specifier);
      if (!name || name === 'electron') continue;
      const locked = lock.packages[`node_modules/${name}`];
      if (!manifest.dependencies?.[name] || !locked || locked.dev === true) failures.push(`${file}: ${specifier}`);
    }
  }
  assert.deepEqual(failures, [], '製品の直接依存は開発専用依存や未宣言のパッケージにできない');
});

test('ElectronのOS起動境界は検証先を持ち、追加時に再監査する', async () => {
  assert.deepEqual(collectElectronShellBoundaries('shell.openPath(path); shell.openExternal(url);'), ['openExternal', 'openPath']);
  assert.deepEqual(collectElectronShellBoundaries('opener.openPath(path);'), []);
  assert.throws(() => collectElectronShellBoundaries(null), TypeError);
  const files = auditInventory({ prefixes: ['src', 'scripts'] })
    .filter((file) => /\.(?:js|cjs|mjs)$/u.test(file) && existsSync(path.join(repositoryRoot, file)));
  const found = [];
  for (const file of files) {
    const source = await readAuditSource(path.join(repositoryRoot, file));
    for (const boundary of collectElectronShellBoundaries(source)) found.push(`${file}:${boundary}`);
  }
  const owners = [
    ...['openPath', 'showItemInFolder'].map(method => ['src/electron/workspace-file-opener.js:' + method,
      'tests-node/electron/workspace-artifact-preview-ui-contract.test.js', '実ファイルのハッシュ不一致・親リンク・範囲外ではシェルを呼ばない']),
    ['src/electron/diagnostics-mode.js:showItemInFolder', 'tests-node/electron/package-entrypoint.test.js',
      'packaged diagnostics command creates and reveals the ZIP without importing the main GUI'],
    ['src/electron/main.js:openExternal', 'tests-node/application/mcp-oauth-transaction-application.test.js',
      'starts PKCE authorization only after metadata validation and callback listener readiness'],
    ['src/electron/main.js:openPath', 'tests-node/electron/log-directory-opener.test.js',
      'opens the preselected log directory after creating it on the active platform'],
    ['src/electron/main.js:showItemInFolder', 'tests-node/electron/video-edit-ipc.test.js',
      '動画編集IPCは選択済みの識別子だけを許可し派生元を維持する'],
    ['src/electron/workflow-diagnosis-mode.js:showItemInFolder', 'tests-node/electron/package-entrypoint.test.js',
      'packaged workflow diagnosis writes a private-data-free report and reveals it without loading the GUI'],
  ];
  assert.deepEqual(found.sort(), owners.map(([boundary]) => boundary).sort());
  for (const [boundary, file, title] of owners) {
    assert.ok((await readAuditSource(path.join(repositoryRoot, file))).includes(title), boundary);
  }
});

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

test('画像派生比較の実測入口は明示実行と期限付き所有領域を要求する', async () => {
  const source = await readFile(path.join(repositoryRoot, 'scripts/verify-approved-image-lineage.js'), 'utf8');
  assert.match(source, /process\.argv\[2\] !== '--approved-15-minutes'/u);
  assert.match(source, /AbortSignal\.timeout\(/u);
  assert.match(source, /createTestUserDataEnvironment\(process\.cwd\(\)\)/u);
  assert.match(source, /finally \{ isolated\.cleanup\(\); \}/u);
});

test('CPUメディア比較の入口は明示した実行物と期限付き所有領域を要求する', async () => {
  const source = await readFile(path.join(repositoryRoot, 'scripts/compare-cpu-media-processing.js'), 'utf8');
  assert.match(source, /mode !== '--compare-cpu-media'/u);
  assert.match(source, /path\.isAbsolute\(ffmpeg/u);
  assert.match(source, /AbortSignal\.timeout\(/u);
  assert.match(source, /finally \{ isolated\.cleanup\(\); \}/u);
});

test('製品と配布スクリプトの子プロセス境界は検証先を明示する', async () => {
  const files = auditInventory({ prefixes: ['src', 'scripts'] })
    .filter((file) => /\.(?:js|cjs|mjs)$/u.test(file) && existsSync(path.join(repositoryRoot, file)));
  const found = [];
  for (const file of files) {
    if (collectChildProcessImports(await readAuditSource(path.join(repositoryRoot, file))).length) found.push(file);
  }
  const owners = [
    ['scripts/development-validation.js', 'tests-node/test-infrastructure/development-validation.test.js', '検証範囲と配布の明示指定を検査する'],
    ['scripts/development-review.js', 'tests-node/test-infrastructure/development-review.test.js', '監査は明示指定し、未知の引数を拒否する'],
    ['src/platform/windows-zip-inventory-extraction.js', 'tests-node/application/llama-cpp-backend.test.js', 'Windows ZIP extraction rejects unsupported platforms before accessing files'],
    ['scripts/compare-cpu-media-processing.js', 'tests-node/test-infrastructure/legacy-source-classification.test.js', 'CPUメディア比較の入口は明示した実行物と期限付き所有領域を要求する'],
    ['scripts/verify-approved-image-lineage.js', 'tests-node/test-infrastructure/legacy-source-classification.test.js', '画像派生比較の実測入口は明示実行と期限付き所有領域を要求する'],

    ['scripts/verify-local-speech-segments.js', 'tests-node/platform/media-composition-adapters.test.js', '複数話者実測入口は明示実行と期限付き所有領域を要求する'],
    ['scripts/evaluate-core-multiseed.js', 'tests-node/platform/local-backend-comparison-verification.test.js', 'Core複数シード評価は明示した期限・依頼上限・所有接続を要求し、監査は台帳を照合する'],
    ['scripts/verify-managed-gpu-service.js', 'tests-node/application/media-gpu-leases.test.js', 'GPU管理実測入口は明示許可、期限、所有領域と接続解放を要求する'],
    ['scripts/verify-approved-openpose.js', 'tests-node/platform/media-runtime-adapters.test.js', '姿勢制御実測入口は固定資産と所有領域、期限を要求する'],
    ['scripts/verify-redeployed-media.js', 'tests-node/test-infrastructure/redeployed-media-verification.test.js', '再配備メディア検証は明示実行と容量検査を要求し取得を許可しない'],
    ['scripts/verify-comfy-readiness.js', 'tests-node/test-infrastructure/redeployed-media-verification.test.js', 'ComfyUI 起動診断は明示実行と所有領域を要求する'],
    ['scripts/verify-redeployed-background.cjs', 'tests-node/test-infrastructure/redeployed-media-verification.test.js', '背景の実検証は所有領域の Electron を非表示で起動し終了後に清掃する'],
    ['scripts/verify-approved-lip-sync.js', 'tests-node/platform/media-runtime-adapters.test.js', '口唇同期実測入口は固定資産と所有領域、期限を要求する'],
    ['scripts/verify-approved-trailer-integration.js', 'tests-node/platform/media-composition-adapters.test.js', '実動画と音声の統合入口は固定資産と期限付き所有領域を要求する'],
    ['scripts/verify-approved-birefnet.js', 'tests-node/platform/media-runtime-adapters.test.js', '背景除去実測入口は固定資産と期限付きの所有領域を要求する'],
    ['scripts/verify-approved-video-transform.js', 'tests-node/platform/media-composition-adapters.test.js', '動画変換実測入口は一件の期限付き実行と所有領域を要求する'],
    ['scripts/verify-media-memory-comparison.js', 'tests-node/platform/local-backend-comparison-verification.test.js', '省メモリ実測入口は期限、所有台帳、資源照会と清掃を要求する'],
    ['scripts/verify-video-transform-ffmpeg.js', 'tests-node/platform/ffmpeg-media-processing.test.js', '動画ガイド実測入口は合成素材と所有領域を使用する'],
    ['src/platform/ffmpeg-media-composition.js', 'tests-node/platform/media-composition-adapters.test.js', 'メディアアダプターは所有領域と版を照合し、不正操作を拒否して清掃する'],
    ['src/platform/ffmpeg-video-frames.js', 'tests-node/platform/media-composition-adapters.test.js', 'メディアアダプターは所有領域と版を照合し、不正操作を拒否して清掃する'],
    ['scripts/verify-approved-ltx-generation.js', 'tests-node/platform/media-composition-adapters.test.js', '動画実測入口は明示実行と固定資産、期限、所有領域を要求する'],
    ['src/platform/confirmed-nvidia-capacity-query.js', 'tests-node/platform/media-runtime-adapters.test.js', 'GPU照会は固定の実行物と読み取り引数だけを明示呼出しで使用する'],
    ['src/platform/ffmpeg-media-processing.js', 'tests-node/platform/ffmpeg-media-processing.test.js', 'FFmpeg変換は固定引数と所有出力を使い、失敗時に清掃する'],
    ['scripts/verify-approved-sdxl-generation.js', 'tests-node/platform/local-backend-comparison-verification.test.js', '承認済み実測入口は固定資産、所有接続、永続台帳と回数制限を要求する'],
    ['scripts/verify-approved-image-assets.js', 'tests-node/platform/local-backend-comparison-verification.test.js', '追加実測入口は承認上限と所有資産を照合する'],
    ['scripts/verify-renewed-sdxl-edits.js', 'tests-node/platform/local-backend-comparison-verification.test.js', '追加実測入口は承認上限と所有資産を照合する'],
    ['scripts/verify-approved-sdxl-edits.js', 'tests-node/platform/local-backend-comparison-verification.test.js', '画像編集実測入口は固定資産、所有接続、台帳と承認上限を要求する'],
    ['scripts/verify-local-backend-comparison.js', 'tests-node/platform/local-backend-comparison-verification.test.js', '実測入口は承認済み固定資産、直列実行、回数と時間の上限を要求する'],
    ['scripts/verify-local-lip-sync-schema.js', 'tests-node/platform/media-runtime-adapters.test.js', '口唇同期の静的照合入口は取得済み定義だけを明示実行で読む'],
    ['scripts/verify-windows-archive-extraction.js', 'tests-node/platform/windows-7z-extraction.test.js', 'Windows の展開一覧はリンク、逸脱、重複と容量超過を拒否する'],
    ['src/platform/voicevox-process-port.js', 'tests-node/application/voicevox-runtime.test.js', '所有 VOICEVOX だけを起動し、待受先を検証して停止する'],
    ['scripts/verify-approved-core-settings.js', 'tests-node/platform/core-settings-verification.test.js', 'Core実測入口は固定モデルと期限、所有接続を要求する'],
    ['src/platform/comfyui-process-port.js', 'tests-node/application/comfyui-runtime.test.js', '所有 ComfyUI だけをループバックで起動し、終了時は所有ハンドルだけを停止する'],
    ['src/platform/windows-7z-extraction.js', 'tests-node/platform/windows-7z-extraction.test.js', 'Windows の展開一覧はリンク、逸脱、重複と容量超過を拒否する'],
    ['scripts/verify-local-media-capacity.js', 'tests-node/platform/local-media-capacity-verification.test.js', 'GPU 実測の入口は明示実行と固定の読み取り照会に限定する'],
    ['scripts/verify-text-image-residency.js', 'tests-node/platform/text-image-residency-diagnostic.test.js', '常駐診断は明示実行と期限、既存資産の読取と所有プロセスの解放を要求する'],
    ['scripts/evaluate-language-and-ui-trials.js', 'tests-node/test-infrastructure/typescript-tooling.test.js', '型検査と画面試験の入口は固定依存と所有領域を使用する'],
    ['scripts/verify-typescript-build.js', 'tests-node/test-infrastructure/typescript-tooling.test.js', '型検査と画面試験の入口は固定依存と所有領域を使用する'],
    ['scripts/run-typescript-tests.js', 'tests-node/test-infrastructure/typescript-tooling.test.js', '型検査と画面試験の入口は固定依存と所有領域を使用する'],
    ['scripts/trials/run-ui-trial.js', 'tests-node/test-infrastructure/typescript-tooling.test.js', '型検査と画面試験の入口は固定依存と所有領域を使用する'],
    ['scripts/measure-progress-output.js', 'tests-node/test-infrastructure/development-progress.test.js', '進捗照会の比較は同じ状態・根拠末尾・依存判定を要求する'],
    ['scripts/evaluate-validation-stages.js', 'tests-node/test-infrastructure/validation-stage-measurement.test.js', '検証段階の集計は欠測と失敗を除外せず判定不能にする'],
    ['scripts/evaluate-test-detection.js', 'tests-node/test-infrastructure/test-detection-evaluation.test.js', '選択した実テストは正常実装を受け入れ所有確認の変異を検出する'],
    ['scripts/run-gui-sandbox.js', 'tests-node/test-infrastructure/gui-sandbox.test.js', '自分が起動したSandboxの識別子だけを受け取る'],
    ['scripts/run-visual-test.js', 'tests-node/test-infrastructure/gui-sandbox.test.js', '可視実行器は登録済みの入口だけを検証先へ渡す'],
    ['scripts/audit-document-inventory.js', 'tests-node/test-infrastructure/document-inventory.test.js', '資料の責務と正本を分類し、未分類を完了扱いにしない'],
    ['src/platform/background-process-spawn.js', 'tests-node/platform/background-process-spawn.test.js', 'POSIXの起動はWindows専用ランチャーを取得せず標準のプロセス起動を使う'],
    ['src/platform/windows-hidden-console-spawn.js', 'tests-node/platform/windows-hidden-console-spawn.test.js', 'Windowsではコンソール保持用ランチャーへ引数と標準入出力をそのまま渡す'],
    ['src/platform/windows-process-ownership.js', 'tests-node/platform/windows-hidden-console-spawn.test.js', '所有補助の準備通知後だけ再起動を予約し、不正な通知は拒否する'],
    ['src/platform/windows-hidden-console-launcher-build.js', 'tests-node/platform/windows-hidden-console-spawn.test.js', 'Windowsランチャービルドは不正な出力先を拒否する'],
    ['src/platform/windows-speech-build.js', 'tests-node/platform/windows-speech-port.test.js', 'Windows音声のビルドは相対出力先を拒否する'],
    ['scripts/ensure-electron-windows-sandbox-access.js', 'tests-node/platform/electron-windows-sandbox-access.test.js', 'Windows Electron install grants AppContainer read and execute access to its runtime directory'],
    ['scripts/package-electron.js', 'tests-node/platform/electron-packaging.test.js', 'the desktop package command checks its release target before filesystem changes and CI marks ephemeral builds'],
    ['scripts/profile-gui-tests.js', 'tests-node/test-infrastructure/gui-test-runner.test.js', 'GUI実行の段階と整理の時間を個別に通知する'],
    ['scripts/profile-test-resources.js', 'tests-node/test-infrastructure/test-performance-observation.test.js', 'Windows資源計測は固定suiteを所有領域のネイティブ補助から実行して清掃する'],
    ['src/platform/koboldcpp-port-ownership.js', 'tests-node/platform/koboldcpp-port-ownership.test.js', 'OS 検査は固定の netstat 引数を使用し、失敗・非対応環境では不明を返す'],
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
  const files = auditInventory({ prefixes: ['src', 'scripts'] })
    .filter((file) => /\.(?:js|cjs|mjs)$/u.test(file) && existsSync(path.join(repositoryRoot, file)));
  const found = [];
  for (const file of files) {
    if (collectFileSystemImports(await readAuditSource(path.join(repositoryRoot, file))).length) found.push(file);
  }
  assert.deepEqual(found.filter((file) => /^src\/(?:domain|application)\//u.test(file)), [],
    'DomainとApplicationはファイルシステムをPort経由で利用する');
  const owners = [
    ['scripts/render-test-execution-boundaries.js', 'test-infrastructure/side-effect-lanes', '検証コマンドの副作用分類をすべて実行契約に対応付ける'],
    ['src/platform/setup-file-revisions.js', 'platform/setup-file-revisions', '表示用の変更検出は配置、台帳、モデル一覧の変更を区別する'],
    ['scripts/core-evaluation-snapshot.js', 'test-infrastructure/legacy-source-classification', '評価スナップショットは所有マーカーと専用領域を検査する'],
    ['scripts/calibrate-model-routing.js', 'domain/calibrate-model-routing', '開発集合の単一ロール置換だけを校正し、欠測ケースを除外する'],
    ['scripts/compare-mixed-model-workflows.js', 'domain/compare-mixed-model-workflows', '実行経路と全シードの結果を対比較する'],
    ['scripts/review-mixed-model-workflows.js', 'domain/review-mixed-model-workflows', 'モデル名を隠した採点を対応表で復元し、改変と根拠不足を拒否する'],
    ['scripts/evaluate-model-routing-policy.js', 'domain/model-routing-evaluation', '開発集合だけで選択し保留集合では結果を独立集計する'],
    ['scripts/update-development-plan.js', 'test-infrastructure/update-development-plan', '完了時は詳細・進捗・選択条件を履歴へ移し、入力を検査する'],
    ['src/platform/local-execution-resource-observation.js', 'platform/local-execution-resource-observation', 'GPU observation excludes software devices and tolerates unavailable loaders'],
    ['scripts/model-storage-directory.js', 'platform/models-directory', '設定されたモデル取得先を読み、未指定と不正な設定を区別する'],
    ['src/electron/video-edit-ipc.js', 'electron/video-edit-ipc', '動画編集IPCは選択済みの識別子だけを許可し派生元を維持する'],
    ['src/platform/windows-zip-inventory-extraction.js', 'application/llama-cpp-backend', 'Windows ZIP extraction rejects unsupported platforms before accessing files'],
    ['scripts/compare-cpu-media-processing.js', 'test-infrastructure/legacy-source-classification', 'CPUメディア比較の入口は明示した実行物と期限付き所有領域を要求する'],
    ['src/platform/lan-web-tls-material.js', 'platform/lan-web-tls-material', '生成した証明書と鍵は新規の専用領域にだけ保存する'],
    ['scripts/score-roleplay-format.js', 'domain/core-roleplay-format-cases', '書式採点は台詞と地の文の区切りを検査する'],
    ['scripts/score-roleplay-operations.js', 'domain/core-roleplay-operation-cases', '運用採点は欠落、古い事実、順序違反を区別する'],
    ['scripts/compare-core-answer-quality.js', 'domain/core-general-cases', '回答比較は完全な対応試行と同一条件を要求する'],
    ['scripts/compare-core-primary.js', 'domain/core-primary-cases', '主力評価の対比較は工程、回答、事実、欠測を区別する'],
    ['scripts/compare-core-roleplay.js', 'domain/core-primary-cases', '役柄比較は書式違反と回答欠測を区別する'],
    ['scripts/prepare-core-primary-review.js', 'domain/core-primary-cases', '対比較票は未記入を拒否し出所開示後に改善と安全性を別集計する'],
    ['scripts/score-core-primary-review.js', 'domain/core-primary-cases', '対比較票は未記入を拒否し出所開示後に改善と安全性を別集計する'],
    ['scripts/compare-core-work-design.js', 'domain/core-work-design-comparison', '工程比較は完全な同条件の試行だけを集計する'],
    ['scripts/compare-adaptive-workflow.js', 'domain/core-multiseed-cases', '用途別比較は対応する完全な試行だけを集計し条件差を拒否する'],
    ['scripts/analyze-core-consensus.js', 'domain/core-multiseed-cases', 'Coreの過半数分析は欠測と三者不一致を成功に含めない'],
    ['scripts/evaluate-core-multiseed.js', 'platform/local-backend-comparison-verification', 'Core複数シード評価は明示した期限・依頼上限・所有接続を要求し、監査は台帳を照合する'],
    ['scripts/audit-core-multiseed.js', 'platform/local-backend-comparison-verification', 'Core複数シード評価は明示した期限・依頼上限・所有接続を要求し、監査は台帳を照合する'],
    ['scripts/evaluate-common-prompt-contract.js', 'platform/local-backend-comparison-verification', '共通指示実測は固定資産と承認期限、依頼上限、所有接続を照合する'],
    ['scripts/verify-managed-gpu-service.js', 'application/media-gpu-leases', 'GPU管理実測入口は明示許可、期限、所有領域と接続解放を要求する'],
    ['scripts/verify-media-memory-comparison.js', 'platform/local-backend-comparison-verification', '省メモリ実測入口は期限、所有台帳、資源照会と清掃を要求する'],
    ['scripts/verify-approved-video-transform.js', 'platform/media-composition-adapters', '動画変換実測入口は一件の期限付き実行と所有領域を要求する'],
    ['src/platform/ffmpeg-media-composition.js', 'platform/media-composition-adapters', 'メディアアダプターは所有領域と版を照合し、不正操作を拒否して清掃する'],
    ['src/platform/ffmpeg-media-export.js', 'platform/media-composition-adapters', '媒体書き出しは検証後だけ保存し、失敗時も所有領域を清掃する'],
    ['src/platform/ffmpeg-video-frames.js', 'platform/media-composition-adapters', 'メディアアダプターは所有領域と版を照合し、不正操作を拒否して清掃する'],
    ['src/platform/media-goal-storage.js', 'platform/media-composition-adapters', 'メディアアダプターは所有領域と版を照合し、不正操作を拒否して清掃する'],
    ['src/platform/remote-media-journal.js', 'platform/media-composition-adapters', 'メディアアダプターは所有領域と版を照合し、不正操作を拒否して清掃する'],
    ['src/platform/remote-media-artifact-storage.js', 'platform/remote-media-artifact-storage', '外部音声は指紋と WAV を検査してから管理領域に保存する'],
    ['scripts/verify-approved-voicevox.js', 'platform/media-composition-adapters', 'VOICEVOX実測入口は明示実行と所有バックエンドを要求する'],
    ['scripts/verify-approved-voicevox-morph.js', 'platform/media-composition-adapters', '声質変換実測入口は既存資産と一件の期限付き合成を要求する'],
    ['scripts/verify-approved-ltx-generation.js', 'platform/media-composition-adapters', '動画実測入口は明示実行と固定資産、期限、所有領域を要求する'],
    ['scripts/verify-approved-trailer-integration.js', 'platform/media-composition-adapters', '実動画と音声の統合入口は固定資産と期限付き所有領域を要求する'],
    ['scripts/verify-approved-direct-report.js', 'platform/core-settings-verification', '直接回答実測入口は指定モデルと所有接続、時間と依頼数の上限を要求する'],
    ['scripts/verify-approved-birefnet.js', 'platform/media-runtime-adapters', '背景除去実測入口は固定資産と期限付きの所有領域を要求する'],
    ['src/platform/ffmpeg-media-processing.js', 'platform/ffmpeg-media-processing', 'FFmpeg変換は固定引数と所有出力を使い、失敗時に清掃する'],
    ['src/platform/audio-gallery-storage.js', 'platform/audio-gallery-storage', '音素材一覧は指紋・権限・お気に入り・派生元の取消を照合する'],
    ['scripts/verify-comfyui-managed-install.js', 'platform/ffmpeg-media-processing', 'FFmpeg変換は固定引数と所有出力を使い、失敗時に清掃する'],
    ['scripts/verify-local-goal-and-settings.js', 'platform/local-backend-comparison-verification', '目標実測入口は残り回数と構造化応答の検証を要求する'],
    ['scripts/verify-local-lip-sync-schema.js', 'platform/media-runtime-adapters', '口唇同期の静的照合入口は取得済み定義だけを明示実行で読む'],
    ['scripts/verify-approved-sdxl-generation.js', 'platform/local-backend-comparison-verification', '承認済み実測入口は固定資産、所有接続、永続台帳と回数制限を要求する'],
    ['scripts/verify-approved-sdxl-edits.js', 'platform/local-backend-comparison-verification', '画像編集実測入口は固定資産、所有接続、台帳と承認上限を要求する'],
    ['scripts/verify-approved-text-evaluation.js', 'platform/local-backend-comparison-verification', '承認済み実測入口は固定資産、所有接続、永続台帳と回数制限を要求する'],
    ['scripts/summarize-renewed-role-pairs.js', 'platform/paired-role-evaluation', '再評価は同じ実行の両側だけを対応付け無効な組を残す'],
    ['scripts/verify-approved-image-assets.js', 'platform/local-backend-comparison-verification', '追加実測入口は承認上限と所有資産を照合する'],
    ['scripts/verify-renewed-sdxl-edits.js', 'platform/local-backend-comparison-verification', '追加実測入口は承認上限と所有資産を照合する'],
    ['scripts/verify-renewed-text-evaluation.js', 'platform/local-backend-comparison-verification', '追加実測入口は承認上限と所有資産を照合する'],
    ['scripts/verify-retry-invalid-role-pairs.js', 'platform/local-backend-comparison-verification', '追加実測入口は承認上限と所有資産を照合する'],
    ['scripts/verify-unmeasured-role-cases.js', 'platform/local-backend-comparison-verification', '未測定課題の実測は固定資産と期限と所有接続を照合する'],
    ['scripts/verify-local-backend-comparison.js', 'platform/local-backend-comparison-verification', '実測入口は承認済み固定資産、直列実行、回数と時間の上限を要求する'],
    ['src/platform/safetensors-inspection.js', 'platform/safetensors-inspection', 'Safetensors の形状、領域、長さを実ファイルと照合する'],
    ['scripts/verify-windows-archive-extraction.js', 'platform/windows-7z-extraction', 'Windows の展開一覧はリンク、逸脱、重複と容量超過を拒否する'],
    ['src/platform/voicevox-process-port.js', 'application/voicevox-runtime', '所有 VOICEVOX だけを起動し、待受先を検証して停止する'],
    ['scripts/verify-approved-core-settings.js', 'platform/core-settings-verification', 'Core実測入口は固定モデルと期限、所有接続を要求する'],
    ['src/platform/comfyui-process-port.js', 'application/comfyui-runtime', '所有 ComfyUI だけをループバックで起動し、終了時は所有ハンドルだけを停止する'],
    ['src/platform/confirmed-nvidia-capacity-query.js', 'platform/media-runtime-adapters', 'GPU照会は固定の実行物と読み取り引数だけを明示呼出しで使用する'],
    ['src/platform/media-job-storage.js', 'platform/media-job-storage', 'メディアジョブ台帳は版競合と不正状態を拒否する'],
    ['src/platform/generated-image-storage.js', 'platform/generated-image-storage', '生成画像は検証して保存し、再読込と書出しで内容を照合する'],
    ['src/platform/generated-video-storage.js', 'platform/generated-video-storage', '派生動画は指紋と参照権限を照合し、拒否と改変を検出する'],
    ['src/platform/text-model-storage-capacity.js', 'platform/text-model-storage-capacity', '保存容量の確認は相対パスと不正な必要量を拒否する'],
    ['src/platform/selected-audio-files.js', 'platform/selected-audio-files', '選択WAVは制限内で読み、既存の保存先を上書きしない'],
    ['src/platform/read-image-workflow-file.js', 'platform/generated-image-storage', '工程ファイルの取込はサイズと構造を検査し、元ファイルを保持する'],
    ['src/platform/image-workflow-storage.js', 'platform/media-job-storage', '画像工程台帳は版を保持し競合を拒否する'],
    ['src/platform/comfy-image-reference-stage.js', 'platform/generated-image-storage', '生成画像は検証して保存し、再読込と書出しで内容を照合する'],
    ['src/platform/comfyui-checkpoint-staging.js', 'platform/media-runtime-adapters', '画像モデルは検証して複製し、所有と内容を確認して再利用する'],
    ['src/platform/comfyui-workspace.js', 'application/comfyui-runtime', '所有 ComfyUI だけをループバックで起動し、終了時は所有ハンドルだけを停止する'],
    ['src/platform/windows-7z-extraction.js', 'platform/windows-7z-extraction', 'Windows の展開一覧はリンク、逸脱、重複と容量超過を拒否する'],
    ['scripts/verify-local-media-capacity.js', 'platform/local-media-capacity-verification', 'GPU 実測の入口は明示実行と固定の読み取り照会に限定する'],
    ['scripts/verify-text-image-residency.js', 'platform/text-image-residency-diagnostic', '常駐診断は明示実行と期限、既存資産の読取と所有プロセスの解放を要求する'],
    ['src/platform/managed-asset-storage.js', 'application/managed-asset-installation', '管理資産は許可と各段階の容量判定後に検証済み版だけを切り替える'],
    ['src/platform/verified-zip-extraction.js', 'platform/verified-zip-extraction', '検証済み ZIP は固定したファイルだけを展開し、逸脱とリンクを拒否する'],
    ['scripts/verify-typescript-build.js', 'test-infrastructure/typescript-tooling', '型検査と画面試験の入口は固定依存と所有領域を使用する'],
    ['scripts/run-typescript-tests.js', 'test-infrastructure/typescript-tooling', '型検査と画面試験の入口は固定依存と所有領域を使用する'],
    ['scripts/trials/run-ui-trial.js', 'test-infrastructure/typescript-tooling', '型検査と画面試験の入口は固定依存と所有領域を使用する'],
    ['scripts/trials/ui-trial-electron.cjs', 'test-infrastructure/typescript-tooling', '型検査と画面試験の入口は固定依存と所有領域を使用する'],
    ['scripts/audit-style-overrides.js', 'test-infrastructure/style-overrides', '操作部品の外観規則をコメントと関数内の区切りを保って抽出する'],
    ['scripts/build-local-web.js', 'application/local-web-read-runtime', 'WebビルドはローカルのReact資産を生成先へ出力する'],
    ['scripts/test-wait-trace-preload.js', 'test-infrastructure/wait-trace', '待機診断の記録先と保存内容を所有領域に限定する'],
    ['scripts/trace-test-waits.js', 'test-infrastructure/wait-trace', '待機診断はテスト領域外と不正な対象を起動しない'],
    ['scripts/gui-wait-trace-manifest.js', 'test-infrastructure/combined-wait-evidence', 'GUI記録は現行指紋と成功状態、候補の一意性を要求する'],
    ['scripts/summarize-wait-evidence.js', 'test-infrastructure/combined-wait-evidence', '診断引数と読み取り先は専用領域に限定する'],
    ['src/electron/gui-smoke-focus-audit.js', 'electron/gui-smoke-wait-trace', 'レンダラー診断はタイマーの呼出し位置だけを記録し復元する'],
    ['src/electron/gui-smoke-wait-trace.js', 'electron/gui-smoke-wait-trace', '実行用コードの対応は前後行が一意に一致した場合だけ採用する'],
    ['scripts/profile-common-test-runner.js', 'test-infrastructure/common-profile-corpus', '共通実行器は指紋付きコーパスの指定を要求する'],
    ['scripts/serve-local-web.js', 'application/local-web-read-runtime', '閲覧起動引数はポートと絶対データパスだけを受け付ける'],
    ['src/composition/local-web-read-runtime.js', 'application/local-web-read-runtime', '閲覧専用の実ストアは合成会話を読み取り元を変更しない'],
    ['src/composition/local-web-request-runtime.js', 'application/local-web-request-runtime', 'Web実行は既存の会話経路に接続し不明なセッションを拒否する'],
    ['scripts/build-react-runtime.js', 'electron/react-runtime-build', 'React配布用ビルドは本番定義を使い失敗時もバンドルを閉じる'],
    ['scripts/backend-artifact-fingerprint.js', 'test-infrastructure/backend-artifact-fingerprint', '分割されたGGUFとPEを全バイトで指紋化し形式違いを拒否する'],
    ['scripts/compare-core-live-measurements.js', 'test-infrastructure/core-live-comparison', 'Core比較は同じ条件の対を比較し採用を自動許可しない'],
    ['scripts/evaluate-workflow-outcomes.js', 'domain/core-workflow-benchmark-cli', '成果採点CLIは固定採点票を使い成功宣言の誤りと欠測を区別する'],
    ['scripts/audit-test-assertions.js', 'test-infrastructure/test-wait-inventory', '文字列検査の棚卸しは安全性・構造・振る舞いの確認候補を分ける'],
    ['scripts/audit-test-waits.js', 'test-infrastructure/test-wait-inventory', '待機棚卸しは位置と用途候補を返し、未確定な呼出しも残す'],
    ['scripts/export-gui-sandbox-performance.js', 'test-infrastructure/gui-sandbox', '性能出力はSandbox外の実行を拒否する'],
    ['scripts/evaluate-validation-stages.js', 'test-infrastructure/validation-stage-measurement', '検証段階の集計は欠測と失敗を除外せず判定不能にする'],
    ['scripts/evaluate-test-detection.js', 'test-infrastructure/test-detection-evaluation', '選択した実テストは正常実装を受け入れ所有確認の変異を検出する'],
    ['scripts/run-gui-sandbox.js', 'test-infrastructure/gui-sandbox', 'Sandbox設定は入力と依存物を読み取り専用にし結果だけを書き込み可能にする'],
    ['scripts/run-visual-test.js', 'test-infrastructure/gui-sandbox', '可視実行器は登録済みの入口だけを検証先へ渡す'],
    ['scripts/development-checkpoint.js', 'test-infrastructure/development-checkpoint', '引き継ぎは内容と環境と既存証拠を照合し成功を新規生成しない'],
    ['scripts/development-work-measurement.js', 'test-infrastructure/development-work-measurement', '測定記録は所有領域へ要約だけを保存し異なる所有マーカーを拒否する'],
    ['scripts/find-development-context.js', 'test-infrastructure/development-context', '実際の正本で要求・方針・知見・計画・移行の定義を見つける'],
    ['scripts/evaluate-development-context.js', 'test-infrastructure/development-context', '資料取得の比較は実際の正本と照合し利用量を未計測と報告する'],
    ['scripts/summarize-development-test-output.js', 'test-infrastructure/development-test-output-summary', '開発用要約CLIは標準入力から結果を返し不完全な入力を拒否する'],
    ['scripts/summarize-paired-role-evaluation.js', 'platform/paired-role-evaluation', '欠測、重複、無効な成功は対比較から拒否する'],
    ['scripts/summarize-remaining-role-pairs.js', 'platform/paired-role-evaluation', '残候補の途中記録を完了した対と区別し重複を拒否する'],
    ['scripts/setup-default-models.js', 'application/default-model-setup', '既定モデルの取得は選択済み設定を変更せず各ファイルを検証付きで依頼する'],
    ['src/platform/default-model-download.js', 'platform/default-model-download', 'モデル取得は検証後だけ確定し一時領域を片付ける'],
    ['src/platform/resumable-text-model-stage.js', 'platform/default-model-download', '所有する部分取得は取消後に範囲取得で再開し、検証後だけ確定する'],
    ['scripts/report-test-performance.js', 'test-infrastructure/test-performance-observation', '継続報告は失敗を数え、条件別に分け、観測不足を明示する'],
    ['scripts/compare-test-profiles.js', 'test-infrastructure/test-time-regression', '時間回帰は同条件の中央値を使い、条件不足や失敗では判定を保留する'],
    ['scripts/development-progress.js', 'test-infrastructure/development-progress', '現行の正本から計画と移行の集計を生成する'],
    ['scripts/audit-document-inventory.js', 'test-infrastructure/document-inventory', '相対リンクと明示パスの参照を正規化し、重複資料を抽出する'],
    ['src/platform/windows-hidden-console-launcher-build.js', 'platform/windows-hidden-console-spawn', 'Windowsランチャービルドは不正な出力先を拒否する'],
    ['scripts/aggregate-core-measurements.js', 'domain/core-measurement-aggregation', 'Core測定集計CLIは入力を集計し不正なJSONを失敗として返す'],
    ['scripts/ataraxia-cli.js', 'application/cli-session-integration', 'Node CLI creates a real project/session through existing stores and preserves the task contract'],
    ['scripts/audit-ui-design.js', 'test-infrastructure/ui-design-audit', 'UI監査は未確認と期限超過を合格扱いしない'],
    ['scripts/ui-operation-contracts.js', 'test-infrastructure/ui-operation-contracts', '現行のUI操作契約は実在するテストとスモーク結果へ対応する'],
    ['scripts/ui-ux-evaluation.js', 'test-infrastructure/ui-ux-evaluation', '利用者評価は完了率と操作負荷を分けて集計し失敗を完了時間に混ぜない'],
    ['scripts/audit-ui-render-evidence.js', 'test-infrastructure/ui-render-evidence', 'UI描画証拠は成功した現行ソース版の測定だけを受け付ける'],
    ['scripts/diagnose-workflow.js', 'electron/package-entrypoint', 'packaged workflow diagnosis writes a private-data-free report and reveals it without loading the GUI'],
    ['scripts/evaluate-workspace-retrieval.js', 'domain/workspace-retrieval-evaluation', '開発集合と保留集合を実際の検索器で別々に測定する'],
    ['scripts/evaluate-rag-embeddings.js', 'domain/rag-embedding-quality-lane', '合成集合の評価は注入した埋め込みを使用し測定結果と識別情報を保持する'],
    ['scripts/evaluate-test-selection.js', 'test-infrastructure/changed-module-dependencies', '変更選択の比較は期待テストの欠落と全件に対する選択数を報告する'],
    ['scripts/evaluate-dependency-graph.js', 'test-infrastructure/dependency-graph-cache', '依存グラフの保存と再読取りは同じグラフを復元する'],
    ['scripts/generate-application-icon.js', 'platform/electron-packaging', '配布アイコンは暗い背景でも識別できる明るい下地と複数サイズを持つ'],
    ['scripts/measure-core-workflow-benchmark.js', 'domain/core-workflow-benchmark-cli', '成果採点CLIは固定採点票を使い成功宣言の誤りと欠測を区別する'],
    ['scripts/prepare-core-workflow-review.js', 'domain/core-workflow-review-packet', '独立レビュー候補は開発集合と分離され、未承認のまま内容ハッシュを生成できる'],
    ['scripts/measure-security-review-benchmark.js', 'domain/security-review-benchmark-cli', 'セキュリティ採点CLIは欠落ケースと不正JSONを失敗として報告する'],
    ['scripts/package-electron.js', 'platform/electron-packaging', 'the desktop package command checks its release target before filesystem changes and CI marks ephemeral builds'],
    ['scripts/verify-desktop-package.js', 'platform/electron-packaging', '配布指紋は欠落・差異・空の対象を成功にしない'],
    ['scripts/profile-gui-tests.js', 'test-infrastructure/gui-test-runner', 'GUI実行の段階と整理の時間を個別に通知する'],
    ['scripts/check-hypothesis-source-cost.js', 'domain/hypothesis-source-cost', '仮説比較の取得費用と結論差を同じ資料で記録する'],
    ['scripts/check-observed-source-actions.js', 'domain/observed-source-actions', '観測結果で追加読取を選び書込みは承認へ戻す'],
    ['scripts/profile-test-resources.js', 'test-infrastructure/test-performance-observation', 'Windows資源計測は固定suiteを所有領域のネイティブ補助から実行して清掃する'],
    ['scripts/redeploy-model-assets.js', 'platform/media-runtime-adapters', '再配備は照合済みファイルを上書きせず元ファイルを保持する'],
    ['scripts/summarize-role-prompt-revision.js', 'domain/role-prompt-revision-summary', 'プロンプト比較は全反復を集計し候補を自動有効化しない'],
    ['src/composition/node-agent-runtime.js', 'composition/agent-workflow-runtime', 'composes the shared Session workflow with stored prompts, model preset, workspace and diagnostics'],
    ['src/electron/bootstrap.js', 'electron/bootstrap-runtime', 'records an uncaught Main exception without installing a handler that suppresses Node termination'],
    ['src/electron/gui-smoke-mcp-bearer.js', 'electron/gui-smoke-mcp-bearer', 'MCP認証情報の保存と削除は表示版と非表示版で共有し暗号化も確認する'],
    ['src/electron/gui-smoke-mcp-oauth.js', 'electron/gui-smoke-mcp-oauth', 'OAuth取消・接続・切断の操作契約を表示版と非表示版で検証する'],
    ['src/electron/main.js', 'electron/gui-smoke-evidence-contract', 'GUI cold-start smoke は実再起動の引数保持と終了確認を要求する'],
    ['src/electron/single-instance-lock.js', 'electron/single-instance-lock', 'requests the Electron instance lock during ordinary startup'],
    ['src/platform/diagnostic-bundle.js', 'platform/diagnostic-bundle', '統合JSONLだけをSHA-256一覧付きZIPへ回収する'],
    ['src/platform/diagnostic-logger.js', 'platform/diagnostic-logger', 'every diagnostic event uses the unified JSONL filename'],
    ['src/platform/early-startup-failure-log.js', 'platform/early-startup-failure-log', 'writes bounded bootstrap failure details beneath the Windows local application data root'],
    ['src/platform/gui-smoke-directory.js', 'platform/gui-smoke-directory', '短縮領域は外側の所有マーカーと実パスを照合する'],
    ['src/platform/koboldcpp-download-port.js', 'platform/koboldcpp-download-port', 'streams an official release response into a staging writer, hashes it, applies executable mode and atomically installs'],
    ['src/platform/model-structure-inspection.js', 'platform/safetensors-inspection', '静的解析は形式とヘッダーを確認し破損・変更時は候補を返さない'],
    ['src/platform/model-file-system-adapter.js', 'platform/model-file-system-adapter', 'model filesystem adapter lists supported files recursively, sorts paths, and skips symbolic links'],
    ['src/platform/node-file-system-adapter.js', 'platform/node-file-system-adapter', 'session directory deletion is restricted to valid direct children and refuses active markers'],
    ['src/platform/node-media-capacity-adapter.js', 'platform/media-capacity-adapter', 'observes parent volume for missing paths and preserves unknown on access failure'],
    ['src/platform/media-model-catalog-storage.js', 'application/media-model-catalog-application', '実ファイルの登録・共有・移動と所有外の削除拒否を検証する'],
    ['src/platform/node-project-mutation-lock.js', 'platform/node-project-mutation-lock', 'リンクまたは通常ファイルのProjectルートにはロックを作成しない'],
    ['src/platform/node-workflow-preflight-adapter.js', 'platform/node-workflow-preflight-adapter', '実行前の容量は指定領域の利用可能ブロックから判定する'],
    ['src/platform/public-model-inspector.js', 'platform/media-runtime-adapters', '公開配置モデルは指紋を照合し元ファイルを保持する'],
    ['src/platform/local-model-import-files.js', 'application/local-model-import', '検証付き配置は原本と競合を保持し登録失敗後も再利用できる'],
    ['src/platform/windows-speech-build.js', 'platform/windows-speech-port', 'Windows音声のビルドは相対出力先を拒否する'],
  ];
  assert.deepEqual(found.sort(), owners.map(([file]) => file).sort(), '新しいI/O境界は責務と検証先を分類する');
  for (const [file, testFile, title] of owners) {
    assert.ok((await readFile(path.join(repositoryRoot, `tests-node/${testFile}.test.js`), 'utf8')).includes(title),
      `${file} の検証先が必要です`);
  }
});

test('通信境界はAdapterに限定し拒否・上限・取消の検証先を明示する', async () => {
  const files = auditInventory({ prefixes: ['src', 'scripts'] })
    .filter((file) => /\.(?:js|cjs|mjs)$/u.test(file) && existsSync(path.join(repositoryRoot, file)));
  const found = [];
  for (const file of files) {
    const boundaries = collectNetworkBoundaries(await readAuditSource(path.join(repositoryRoot, file)));
    if (boundaries.length) found.push([file, boundaries]);
  }
  assert.deepEqual(found.filter(([file]) => /^src\/(?:domain|application)\//u.test(file)), [],
    'DomainとApplicationは通信Portを経由する');
  const owners = [
    ['verify-text-image-residency', ['net'], '常駐診断は明示実行と期限、既存資産の読取と所有プロセスの解放を要求する', 'text-image-residency-diagnostic'],
    ['llama-cpp-release-http', ['fetch'], 'release lookup is restricted to official metadata and bounded selection'],
    ['lan-web-access-policy', ['net'], '許可IPと端末認証、期限、失効を独立に確認する'],
    ['lan-web-server', ['https'], 'LAN HTTPS待受は不正設定を起動前に拒否する', 'lan-web-access-policy'],
    ['bounded-range-fetch', ['fetch'], '範囲取得は並列数を制限し、再開位置から順序通りに返す'],
    ['remote-media-http-port', ['fetch'], 'メディアアダプターは所有領域と版を照合し、不正操作を拒否して清掃する', 'media-composition-adapters'],
    ['evaluate-core-multiseed', ['net', 'fetch'], 'Core複数シード評価は明示した期限・依頼上限・所有接続を要求し、監査は台帳を照合する', 'local-backend-comparison-verification'],
    ['evaluate-common-prompt-contract', ['net', 'fetch'], '共通指示実測は固定資産と承認期限、依頼上限、所有接続を照合する', 'local-backend-comparison-verification'],
    ['verify-local-goal-and-settings', ['net', 'fetch'], '目標実測入口は残り回数と構造化応答の検証を要求する', 'local-backend-comparison-verification'],
    ['verify-approved-text-evaluation', ['net', 'fetch'], '承認済み実測入口は固定資産、所有接続、永続台帳と回数制限を要求する', 'local-backend-comparison-verification'],
    ['verify-approved-direct-report', ['net', 'fetch'], '直接回答実測入口は指定モデルと所有接続、時間と依頼数の上限を要求する', 'core-settings-verification'],
    ['verify-renewed-text-evaluation', ['net', 'fetch'], '追加実測入口は承認上限と所有資産を照合する', 'local-backend-comparison-verification'],
    ['verify-retry-invalid-role-pairs', ['net', 'fetch'], '追加実測入口は承認上限と所有資産を照合する', 'local-backend-comparison-verification'],
    ['verify-unmeasured-role-cases', ['net', 'fetch'], '未測定課題の実測は固定資産と期限と所有接続を照合する', 'local-backend-comparison-verification'],
    ['verify-local-backend-comparison', ['net', 'fetch'], '実測入口は承認済み固定資産、直列実行、回数と時間の上限を要求する', 'local-backend-comparison-verification'],
    ['verify-text-model-catalog-metadata', ['fetch'], '公開情報から固定版と LFS 指紋を取得し認証要求と欠損を拒否する', 'huggingface-text-model-metadata'],
    ['comfy-image-http-port', ['fetch'], '画像生成は固定工程、所有接続、容量判定と実 PNG 検証を通して保存する', '../application/comfy-image-generation'],
    ['voicevox-process-port', ['net', 'fetch'], '所有 VOICEVOX だけを起動し、待受先を検証して停止する', '../application/voicevox-runtime'],
    ['verify-approved-core-settings', ['net', 'fetch'], 'Core実測入口は固定モデルと期限、所有接続を要求する', 'core-settings-verification'],
    ['comfyui-process-port', ['net', 'fetch'], '所有 ComfyUI だけをループバックで起動し、終了時は所有ハンドルだけを停止する', '../application/comfyui-runtime'],
    ['managed-asset-storage', ['fetch'], '許可外への転送を追跡せず、取消後は切替を行わない', '../application/managed-asset-installation'],
    ['default-model-download', ['fetch'], '既存の検証済みファイルは取得せず安全でない転送先を拒否する'],
    ['audio-transcription-http-port', ['fetch'], 'rejects remote endpoints, redirects, invalid JSON and oversized responses before accepting a transcript'],
    ['voicevox-http-port', ['fetch'], 'VOICEVOXはループバックだけに問い合わせ、調整値と話者を合成へ渡す'],
    ['completion-http-adapter', ['fetch'], 'rejects unsafe server and endpoint values before invoking fetch'],
    ['huggingface-text-model-metadata', ['fetch'], '公開情報から固定版と LFS 指紋を取得し認証要求と欠損を拒否する'],
    ['koboldcpp-download-port', ['fetch'], 'follows only bounded HTTPS GitHub release redirects and rejects unsafe destinations before I/O'],
    ['koboldcpp-external-backend-port', ['fetch'], 'rejects redirect, oversized response and non-HTTPS remote endpoint'],
    ['koboldcpp-process-port', ['fetch'], 'KoboldCpp process adapter uses executable plus argument array with no shell'],
    ['koboldcpp-release-http-port', ['fetch'], 'reads only the fixed official latest-release endpoint with bounded unauthenticated JSON semantics'],
    ['local-model-diagnostic-adapter', ['fetch'], 'rejects remote hosts and invalid or excessive diagnostic responses'],
    ['local-model-availability-adapter', ['fetch'], '接続確認は生成せず、ロード済みモデルと選択モデルを確認する', 'local-model-availability'],
    ['local-model-token-count-adapter', ['fetch'], 'counts message prompts with the configured local tokenizer contract'],
    ['koboldcpp-chat-template', ['fetch'], '非対応または不明な接続では元の契約を保持し、外部へ検査を送らない'],
    ['local-web-server', ['http'], 'ローカルWeb待受は不正なポートを起動前に拒否する', 'local-web-read-api'],
    ['local-web-entry', ['fetch'], 'Web閲覧は同一オリジンの読取APIだけを使用する', 'local-web-read-api'],
    ['local-web-request-panel', ['fetch'], 'Web依頼操作は同一オリジンの固定APIだけを使用する', 'local-web-read-api'],
    ['mcp-http-fetch-port', ['fetch'], 'rejects invalid sessions, notification IDs, request size, and a pre-aborted operation before fetch'],
    ['mcp-oauth-fetch-port', ['fetch'], 'rejects redirect, oversized response and non-HTTPS external endpoint'],
    ['mcp-oauth-loopback-listener', ['http'], 'rejects unsupported bind addresses and aborts a pending wait when stopped'],
    ['openapi-http-port', ['fetch'], 'rejects malformed requests and request bounds before calling fetch'],
    ['web-research-http-port', ['https', 'dns', 'net', 'fetch'], 'rejects mixed private DNS answers, redirects, and oversized responses'],
    ['workspace-embedding-port', ['fetch'], 'rejects remote profile, invalid vectors, and overlong input without fallback'],
  ];
  assert.deepEqual(found.sort(([left], [right]) => left.localeCompare(right)),
    owners.map(([name, boundaries]) => [name.startsWith('local-web-') && ['local-web-entry', 'local-web-request-panel'].includes(name)
      ? `src/web/${name}.js` : (name.startsWith('verify-') || name.startsWith('evaluate-')) ? `scripts/${name}.js` : `src/platform/${name}.js`, boundaries])
      .sort(([left], [right]) => left.localeCompare(right)), '新しい通信境界は検証先を分類する');
  for (const [name, , title, testName = name] of owners) {
    const source = await readFile(path.join(repositoryRoot, `tests-node/platform/${testName}.test.js`), 'utf8');
    assert.ok(source.includes(title), `${name} の検証先が必要です`);
  }
});

test('旧資産の廃止後も現行の音声・GUI検証を登録する', async () => {
  const support = await readFile(path.join(repositoryRoot, 'tests-node/support/windows-smoke-support.js'), 'utf8');
  const native = await readFile(path.join(repositoryRoot, 'tests-node/fixtures/windows/WindowsSmokeSupportMain.cs'), 'utf8');
  const boundaries = await readFile(path.join(repositoryRoot, 'tests-node/fixtures/windows/WindowsSmokeSupport.cs'), 'utf8');
  for (const name of ['AtaraxiaProcessToken', 'NativePickerWindows']) assert.ok(boundaries.includes('class ' + name));
  assert.match(support, /csc\.exe/u);
  for (const operation of ['token', 'picker', 'speech']) assert.ok(native.includes('"' + operation + '"'));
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

test('入れ子の式を使う動的importとrequireを切り詰めずに検出する', () => {
  assert.deepEqual(findNonLiteralModuleLoads("import(resolvePath(name, suffix)); require(select(name)); import('./fixed.js');"), [
    { loader: 'import', expression: 'resolvePath(name, suffix)' },
    { loader: 'require', expression: 'select(name)' },
  ]);
});

test('実行時loaderとeval workerの境界を検出する', () => {
  assert.deepEqual(findRuntimeLoaderBoundaries("const load = createRequire(url); new Worker(source, { eval: true });"), [
    'createRequire', 'evalWorker',
  ]);
  assert.deepEqual(findRuntimeLoaderBoundaries("import { Worker } from 'node:worker_threads'; new Worker(file);"), []);
});

test('createRequireの別名による読込とresolveの動的引数を識別する', () => {
  const source = "const load = createRequire(url); load('sdk'); load.resolve(name); load(target);";
  assert.deepEqual(findRuntimeRequireCalls(source), [
    { loader: 'load', operation: 'load', argument: "'sdk'", literal: true },
    { loader: 'load', operation: 'resolve', argument: 'name', literal: false },
    { loader: 'load', operation: 'load', argument: 'target', literal: false },
  ]);
});

test('createRequire別名の入れ子式も実行時依存として監査する', () => {
  assert.deepEqual(findRuntimeRequireCalls('const load = createRequire(url); load(resolve(name)); load.resolve(join(a, b));'), [
    { loader: 'load', operation: 'load', argument: 'resolve(name)', literal: false },
    { loader: 'load', operation: 'resolve', argument: 'join(a, b)', literal: false },
  ]);
});

test('製品の実行時requireとresolveの参照先を監査する', async () => {
  const files = auditInventory({ prefixes: ['src', 'scripts'] })
    .filter((file) => /\.(?:js|cjs|mjs)$/u.test(file) && existsSync(path.join(repositoryRoot, file)));
  const calls = [];
  for (const file of files) {
    const source = await readAuditSource(path.join(repositoryRoot, file));
    for (const call of findRuntimeRequireCalls(source)) calls.push([file, call.operation, call.argument, call.literal]);
  }
  assert.deepEqual(calls.sort(), [
    ['scripts/verify-redeployed-background.cjs', 'load', "'electron'", true],
    ['scripts/verify-redeployed-background.cjs', 'load', "'node:child_process'", true],
    ...['electron', 'node:fs', 'node:path', 'node:perf_hooks', 'node:url'].map(name =>
      ['scripts/trials/ui-trial-electron.cjs', 'load', "'" + name + "'", true]),
    ['scripts/ensure-electron-windows-sandbox-access.js', 'resolve', "'electron/package.json'", true],
    ['src/electron/preload.cjs', 'load', "'electron'", true],
    ['src/platform/lmstudio-sdk-tokenizer-adapter.js', 'load', "'@lmstudio/sdk'", true],
    ['src/platform/node-command-regex-matcher.js', 'load', "'node:worker_threads'", true],
  ].sort(), '新しい実行時依存は配布時の解決元と実行条件を監査する');
});

test('DomainとApplicationのruntime-global依存を検出し、現行sourceではPortの外に漏らさない', async () => {
  assert.deepEqual(collectRuntimeGlobalBoundaries('process.env.HOME; process.argv[1]; os.homedir(); performance.now();'), [
    'os.homedir', 'performance.now', 'process.argv', 'process.env',
  ]);
  assert.deepEqual(collectRuntimeGlobalBoundaries('Date.now(); new Date(); new Date(value);', { includeClock: true }), ['Date.now', 'new Date()']);
  const files = auditInventory({ prefixes: ['src/domain', 'src/application'] })
    .filter((file) => /\.(?:js|cjs|mjs)$/u.test(file) && existsSync(path.join(repositoryRoot, file)));
  const violations = [];
  for (const file of files) {
    const source = await readAuditSource(path.join(repositoryRoot, file));
    for (const boundary of [...collectRuntimeGlobalBoundaries(source),
      ...collectFileSystemImports(source).map((kind) => 'filesystem:' + kind),
      ...collectChildProcessImports(source).map((kind) => 'child_process:' + kind)]) {
      violations.push(`${file}:${boundary}`);
    }
  }
  assert.deepEqual(violations, [], 'Domain/Application runtime state must enter through explicit values and Ports');
});

test('製品と補助スクリプトの動的依存境界を明示的に分類する', async () => {
  const files = auditInventory({ prefixes: ['src', 'scripts'] })
    .filter((file) => /\.(?:js|cjs|mjs)$/u.test(file) && existsSync(path.join(repositoryRoot, file)));
  const boundaries = [];
  for (const file of files) {
    const source = await readAuditSource(path.join(repositoryRoot, file));
    for (const boundary of findRuntimeLoaderBoundaries(source)) boundaries.push(`${file}:${boundary}`);
  }
  assert.deepEqual(boundaries.sort(), [
    'scripts/ensure-electron-windows-sandbox-access.js:createRequire',
    'src/platform/lmstudio-sdk-tokenizer-adapter.js:createRequire',
    'src/platform/node-command-regex-matcher.js:evalWorker',
  ], '新しい動的依存は実行条件と検証先を監査してから分類する');
  const sdk = await readFile(path.join(repositoryRoot, 'src/platform/lmstudio-sdk-tokenizer-adapter.js'), 'utf8');
  assert.match(sdk, /ATARAXIA_LMSTUDIO_SDK_ROOT/u);
  assert.match(sdk, /loader\('@lmstudio\/sdk'\)/u);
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
          else if (entry.isFile() && /\.test\.(?:js|ts)$/u.test(candidate)) files.push(`tests-node/${candidate}`);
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
      else if (entry.isFile() && /\.(?:js|cjs|mjs|ts|tsx)$/u.test(entry.name)) files.push(path.posix.join(directory, candidate));
    }
    return files;
  }
  const sourceFiles = await listJavaScriptFiles('src');
  const sources = [...sourceFiles, ...await listJavaScriptFiles('tests-node'), ...await listJavaScriptFiles('scripts')];
  const sourceSet = new Set(sources);
  const dependencyGraph = new Map();
  for (const sourcePath of sources) {
    const contents = await readAuditSource(path.join(repositoryRoot, sourcePath));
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
  const trackedFiles = auditInventory({ trackedOnly: true });
  // 新規資産も変更中の作業ツリーで参照できる。CIでは追跡済み資産が対象になる。
  const available = new Set(auditInventory());
  const markupFiles = trackedFiles.filter((sourcePath) => /\.(?:html|css)$/iu.test(sourcePath));
  const catalog = JSON.parse(await readFile(path.join(repositoryRoot, 'tests-node/test-suites.json'), 'utf8'));
  assert.ok(markupFiles.length > 0, 'HTML/CSS資産の参照監査対象が必要です');
  for (const sourcePath of markupFiles) {
    const source = await readAuditSource(path.join(repositoryRoot, sourcePath));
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
  const trackedFiles = [...new Set(['config.json', ...auditInventory({ trackedOnly: true, prefixes: ['src', 'configs', 'locales', 'data/default-user'] })])]
    .filter((sourcePath) => sourcePath.toLowerCase().endsWith('.json') && existsSync(path.join(repositoryRoot, sourcePath)));
  const available = new Set(auditInventory({ trackedOnly: true }));
  assert.ok(trackedFiles.length > 0, '製品JSONの参照監査対象が必要です');
  let inspectedReferences = 0;
  for (const sourcePath of trackedFiles) {
    const source = await readAuditSource(path.join(repositoryRoot, sourcePath));
    const references = collectJsonPathReferences(source);
    const existingFileReferences = collectJsonExistingFileReferences(source, sourcePath, available);
    for (const reference of existingFileReferences) {
      assert.ok(resolveLocalAssetPath(sourcePath, reference, available),
        `${sourcePath} contains an unresolved JSON file reference: ${reference}`);
    }
    if (sourcePath === 'config.json') {
      assert.deepEqual(references, ['runtime/koboldcpp', 'runtime/koboldcpp/koboldcpp.exe'],
        'default config paths and executable target are explicitly classified');
      const defaults = JSON.parse(source);
      assert.equal(Object.hasOwn(defaults.koboldcpp.paths, 'model_directory'), false,
        'model directory is configured separately from legacy KoboldCpp paths');
      assert.equal(defaults.model_storage_directory, '');
      assert.equal(path.posix.normalize(defaults.koboldcpp.paths.executable),
        path.posix.join(defaults.koboldcpp.paths.install_directory, 'koboldcpp.exe'),
        'KoboldCpp executable is a runtime-installed target beneath its configured install directory');
      for (const section of ['role_contracts', 'workflow_settings', 'agent_harness', 'gui_themes', 'model_parameter_presets']) {
        assert.ok(defaults[section], `${section} must be integrated`);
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
});
