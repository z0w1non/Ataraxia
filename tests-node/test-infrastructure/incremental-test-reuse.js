import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

const digest = (value) => createHash('sha256').update(value).digest('hex');
const normalize = (source) => source.replace(/\r\n/gu, '\n');

// 実行時の外部状態を参照しないことを確認した検査だけを登録する。
// 内容が変わった場合は再実行し、再監査するまで再利用しない。
const audited = Object.freeze({
  'electron/gui-smoke-contrast-waits.test.js': {
    count: 2, files: {
      'tests-node/electron/gui-smoke-contrast-waits.test.js': '89486219eb37d70bd039be1dd7074fd1a8912f768cbb92a67167087265c7a41c',
      'src/electron/gui-smoke-color-contrast.js': '5acea4ca4ac44c83390389d2f60a04471f1174eb53caa021bc1e01a6259ee23a',
      'src/electron/main.js': 'b5cc90a67a84a605e4922378d010c9a13a57dfd536bd70278b490f7a1d08df08',
    },
  },
  'domain/conversation-quote.test.js': {
    count: 4, files: {
      'tests-node/domain/conversation-quote.test.js': '46eeab495be99bec64295bf3fd9d90ac3132668856b08e33f2b05e4695ad3e25',
      'src/domain/conversation-quote.js': '54a936549f5b35193affe8b63c37db865662b0ea24f3ab79f83ad2a2e4a249c2',
    },
  },
  'presentation/conversation-timestamp.test.js': {
    count: 2, files: {
      'tests-node/presentation/conversation-timestamp.test.js': 'aceaa03f6cfa79b62933e102f413ee80f45bba2167858cb22501baf937cebb63',
      'src/presentation/conversation-timestamp.js': 'ca13b62a298cda9e432a2bc52b0e5df38a4a8b8d2383390479fe4bfba8db3220',
    },
  },
  'presentation/snapshot-capacity-status.test.js': {
    count: 4, files: {
      'tests-node/presentation/snapshot-capacity-status.test.js': '1942d167d6fbb3ff219af79ff5cd6de6d7c80bff324da1303ef782ddd274aaee',
      'src/presentation/snapshot-capacity-status.js': '0fd461a67e347bc5608374b8b269257926986763c61248dbc5a4e99ca2eac855',
    },
  },
});

export function createIncrementalTestKey({ files, environment, policy }) {
  return digest(JSON.stringify([policy, environment, [...files].sort(([a], [b]) => a.localeCompare(b))]));
}

export function assessReusableTestResult(entry, key, count) {
  return Boolean(entry && entry.key === key && entry.passed === count && entry.exitCode === 0);
}

export function allowGuiPureReuse({ requested, suiteId, partition, audit }) {
  return requested === true && /^gui-[a-z0-9-]+$/u.test(suiteId ?? '') && partition === 'regular' && audit === false;
}

export function createCaseSelection(changedPaths, rules) {
  if (!Array.isArray(changedPaths) || !changedPaths.length
      || changedPaths.some((file) => !Object.hasOwn(rules, file) || !Array.isArray(rules[file]) || !rules[file].length)) return null;
  return [...new Set(changedPaths.flatMap((file) => rules[file]))].sort();
}

export function buildIncrementalTestBatches(files, selection) {
  if (!selection || !files.includes(selection.file) || !selection.titles.length) return [{ files, pattern: null }];
  const escape = (title) => [...title].map((character) =>
    '.*+?^$()[]{}|'.includes(character) || character === String.fromCharCode(92)
      ? String.fromCharCode(92) + character : character).join('');
  const other = files.filter((file) => file !== selection.file);
  return [
    ...(other.length ? [{ files: other, pattern: null }] : []),
    { files: [selection.file], pattern: `^(?:${selection.titles.map(escape).join('|')})$` },
  ];
}

export async function prepareCaseSelection({ root, files, changedPaths,
  readSource = (file) => readFile(path.join(root, file), 'utf8') }) {
  const file = 'test-infrastructure/gui-test-runner.test.js';
  const rules = {
    'tests-node/test-infrastructure/gui-test-runner.js': [
      '子プロセスの終了未確認時は後続検証と証跡削除を開始しない',
      '非GUIと確認できた変更だけElectron検証を省略する',
      '非GUI登録済みでもGUIから間接参照されれば省略しない',
      '未登録のDomain・開発用資料・単体テストも依存を確認して分類する',
      '明示変更パスは作業ツリー全体の変更選択と区別する',
      'GUIの通常テストを一括実行しても失敗時は非表示検証を開始しない',
      '監査済み機能の変更では逆依存テストと該当GUIだけを実行する',
      '開発時の逐次実行は比較可能な失敗履歴を優先し欠測時は元の順序を保つ',
      'GUI suiteの証跡整理は成功時に一度だけ実行する',
      'GUI suite失敗時も整理し最初の失敗を返す',
      'GUI実行の段階と整理の時間を個別に通知する',
      'GUI段階の期限切れでは終了未確認として整理を行わない',
      'GUI段階のシグナル終了と終了未確認例外では整理を行わない',
      'GUI検証と整理がともに失敗しても最初の失敗と整理の失敗を保持する',
      'GUI証跡整理の起動結果が不明なら終了未確認を返す',
      'GUIスモーク専用変更は全GUI単体と対象スモークを一度ずつ実行する',
      'GUI機能選択は監査済み変更だけを絞り、共有・不明変更を全件へ広げる',
    ],
    'tests-node/test-infrastructure/node-test-timing-reporter.js': [
      'ファイル時間はファイル単位の集計だけを使い失敗を保持する',
    ],
  };
  const titles = createCaseSelection(changedPaths, rules);
  if (!titles || !files.includes(file)) return null;
  try {
    const testSource = normalize(await readSource(`tests-node/${file}`));
    if (digest(testSource) !== 'c71b02485608600bcb2ce0e2a2baa4849fdba133f050e40f92ceb6934efb9587') return null;
    for (const [source, expected] of [
      ['tests-node/test-infrastructure/gui-test-runner.js', ['node:perf_hooks', '../owned-smoke-environment.js', './changed-module-dependencies.js']],
      ['tests-node/owned-smoke-environment.js', []],
      ['tests-node/test-infrastructure/node-test-timing-reporter.js', []],
    ]) {
      const text = await readSource(source);
      if (/\b(?:import\s*\(|require\s*\()/u.test(text)) return null;
      const imports = [...text.matchAll(/\b(?:from\s*|import\s*)['"]([^'"]+)['"]/gu)].map((match) => match[1]);
      if (JSON.stringify(imports) !== JSON.stringify(expected)) return null;
    }
    // 固定ブリッジ試験の監査指紋を更新した。依存探索関数の動作は変更していない。
    for (const [source, expected] of [
      ['tests-node/owned-smoke-environment.js', '1b8da35f674c612c4fd889450972dbd4b72b3a244d982f2a259c515af6b0cf29'],
        ['tests-node/test-infrastructure/changed-module-dependencies.js', '286cafa9c1311afa10fae2f414ebdb57da72ed2e3365273a2d8ed3832a48a0c4'],
      ['tests-node/test-infrastructure/source-dependency-audit.js', 'be0f28f5b5fd99b8ded040bb6cd9a4622b2702c8979064cff379300f4572a057'],
    ]) {
      if (digest(normalize(await readSource(source))) !== expected) return null;
    }
    return { file, titles };
  } catch { return null; }
}

export function incrementalEnvironment(environment = process.env) {
  if (Object.entries(environment).some(([key, value]) => key.startsWith('NODE_') && value)
      || process.execArgv.length) return null;
  return JSON.stringify([process.version, process.platform, process.arch, process.versions.icu,
    process.versions.tz, Intl.DateTimeFormat().resolvedOptions(), environment.TZ ?? null,
    environment.LANG ?? null, environment.LC_ALL ?? null, environment.LC_TIME ?? null]);
}

export async function prepareIncrementalTests({ root, files, environment = incrementalEnvironment(),
  readSource = (file) => readFile(path.join(root, file), 'utf8') }) {
  const entries = [];
  if (!environment) return entries;
  if (!files.some((file) => Object.hasOwn(audited, file))) return entries;
  const policyFiles = new Map();
  try {
    for (const file of ['package.json', 'tests-node/run-test-and-prune.js',
      'tests-node/node-test-execution-partitions.js', 'tests-node/test-infrastructure/incremental-test-reuse.js']) {
      policyFiles.set(file, digest(normalize(await readSource(file))));
    }
  } catch { return entries; }
  for (const file of files) {
    const rule = audited[file];
    if (!rule) continue;
    try {
      const sources = new Map();
      for (const [name, expected] of Object.entries(rule.files)) {
        const actual = digest(normalize(await readSource(name)));
        if (actual !== expected) break;
        sources.set(name, actual);
      }
      if (sources.size !== Object.keys(rule.files).length) continue;
      entries.push({ file, count: rule.count, key: createIncrementalTestKey({
        files: new Map([...sources, ...policyFiles]), environment, policy: 'ataraxia-pure-tests-v1',
      }) });
    } catch { /* 読み取り失敗時は通常実行する。 */ }
  }
  return entries;
}

export function createIncrementalResultStore(root) {
  const directory = path.join(root, 'node_modules', '.cache', 'ataraxia');
  const file = path.join(directory, 'pure-test-results.json');
  return {
    async read() {
      try {
        const envelope = JSON.parse(await readFile(file, 'utf8'));
        return envelope.digest === digest(JSON.stringify(envelope.entries)) && envelope.entries
          && typeof envelope.entries === 'object' ? envelope.entries : {};
      } catch { return {}; }
    },
    async write(entries) {
      const temporary = path.join(directory, `pure-test-results-${randomUUID()}.tmp`);
      let created = false;
      try {
        await mkdir(directory, { recursive: true });
        await writeFile(temporary, JSON.stringify({ entries, digest: digest(JSON.stringify(entries)) }), { flag: 'wx' });
        created = true;
        await rename(temporary, file);
      } catch { /* 再利用できない場合は通常実行する。 */ }
      finally { if (created) await rm(temporary, { force: true }).catch(() => {}); }
    },
  };
}

export function selectReusableTests(files, candidates, saved) {
  const reused = candidates.filter(({ file, key, count }) => assessReusableTestResult(saved?.[file], key, count));
  const omitted = new Set(reused.map(({ file }) => file));
  return { files: files.filter((file) => !omitted.has(file)), reused,
    passed: reused.reduce((total, entry) => total + entry.count, 0) };
}

export function successfulIncrementalEntries(candidates) {
  return Object.fromEntries(candidates.map(({ file, key, count }) => [file, { key, passed: count, exitCode: 0 }]));
}
