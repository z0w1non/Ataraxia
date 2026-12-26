import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { indexActiveLegacyTestDeclarations } from '../legacy-test-crosswalk.js';

const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');

test('スモークの副作用台帳は公開コマンドを重複なく分類する', async () => {
  const doc = await read('docs/TEST_BOUNDARY_COVERAGE.md');
  const packageText = await read('package.json');
  const section = doc.replace(/\r\n/gu, '\n').split('## スモークの副作用台帳\n')[1]?.split('\n## ')[0];
  assert.ok(section);
  const rows = [...section.matchAll(/^\| `(smoke:[^`]+)` \| ([^|]+) \| ([^|]+) \|$/gmu)];
  const expected = Object.keys(JSON.parse(packageText).scripts).filter((name) => name.startsWith('smoke:')).sort();
  assert.deepEqual(rows.map(([, name]) => name).sort(), expected);
  const effects = new Set(['合成ファイル', '子プロセス', 'loopback', 'Electron', '実表示', 'OS資格情報']);
  for (const [, name, classification, condition] of rows) {
    assert.ok(classification.trim().split('・').every((effect) => effects.has(effect)), name);
    assert.ok(condition.trim().length > 0, name);
  }
});

test('重要境界の対応表は実行可能な検査名を参照する', async () => {
  const doc = await read('docs/TEST_BOUNDARY_COVERAGE.md');
  const rows = [...doc.matchAll(/^\| ([^|]+) \| `([^`]+\.test\.js)` \| `([^`]+)` \|$/gmu)];
  for (const boundary of ['正常', 'パス逸脱', 'コマンド拒否', '不正応答', '保存失敗', '取消', 'GUI・CLI共通']) {
    assert.ok(rows.some(([, label]) => label.startsWith(boundary)), boundary);
  }
  const indexes = new Map();
  for (const [, label, file, title] of rows) {
    assert.match(file, /^tests-node\/(?:application|domain|electron|platform|projects)\//u);
    if (!indexes.has(file)) indexes.set(file, indexActiveLegacyTestDeclarations(await read(file)));
    assert.ok(indexes.get(file).has(title), `${label} ${file} ${title}`);
  }
});

test('検証段階の案内は必須コマンドと失敗時の境界を保持する', async () => {
  const guide = await read('tests-node/EVIDENCE_RETENTION.md');
  const scripts = JSON.parse(await read('package.json')).scripts;
  for (const command of ['test:all', 'test:all:links', 'test:ui', 'package:desktop', 'smoke:packaged-electron']) {
    assert.ok(guide.includes('npm run ' + command) && typeof scripts[command] === 'string', command);
  }
  for (const boundary of ['依存を確定できない', '必須の最終検証を省略しない', 'テスト実行権限', '非表示検証で代替しない']) {
    assert.ok(guide.includes(boundary), boundary);
  }
});

function hasNpmCommand(text, command) {
  return new RegExp('npm run ' + command + '(?![\\w:-])', 'u').test(text);
}

test('テスト実行権限は可視入口とリンク専用の初回許可を案内する', async () => {
  const guide = await read('tests-node/EVIDENCE_RETENTION.md');
  const scripts = JSON.parse(await read('package.json')).scripts;
  const section = guide.split('## テスト実行権限')[1]?.split('\n## ')[0] ?? '';
  const rows = section.split(/\r?\n/u).filter((line) => line.startsWith('| '));
  for (const command of ['test:all:links', 'test:ui', 'smoke:electron', 'smoke:electron-runtime',
    'smoke:packaged-electron', 'integration:native-picker', 'integration:native-confirmation']) {
    assert.equal(typeof scripts[command], 'string', command);
    const row = rows.find((line) => line.includes('`npm run ' + command + '`') || line.includes('`' + command + '`'));
    assert.ok(row?.includes('初回') && row.includes('require_escalated'), command);
  }
  const regular = rows.find((line) => line.includes('`npm run test:all`'));
  assert.ok(regular?.includes('通常実行'));
});

function verificationContractIssues(guide, scripts) {
  const stages = guide.split(/\r?\n/u).filter((line) => /^\| (全体|GUI検証|配布ビルド|配布スモーク) \|/u.test(line));
  const expected = [['全体', 'test:all'], ['GUI検証', 'test:ui'],
    ['配布ビルド', 'package:desktop'], ['配布スモーク', 'smoke:packaged-electron']];
  const issues = [];
  for (const [stage, condition] of [['軽量', '資料契約'], ['局所', '関連テスト'], ['機能', '利用側'], ['全体', '影響不明']]) {
    const row = guide.split(/\r?\n/u).find((line) => line.startsWith('| ' + stage + ' |'));
    if (!row?.includes(condition)) issues.push(stage);
  }
  for (const [index, [stage, command]] of expected.entries()) {
    const cells = stages[index]?.split('|').map((cell) => cell.trim());
    if (cells?.[1] !== stage || !cells[2]?.includes('npm run ' + command) || typeof scripts[command] !== 'string') {
      issues.push(stage);
    }
  }
  if (!stages[2]?.includes('必須テスト成功後')) issues.push('配布前の検証');
  if (!stages[0]?.includes('npm run test:all:links') || !stages[0]?.includes('別々')) issues.push('全体');
  if (!stages[1]?.includes('npm run smoke:electron')) issues.push('GUI検証');
  if (!stages[3]?.includes('独立した') || !stages[3]?.includes('一時')) issues.push('配布物の識別');
  const permissions = guide.split('## 権限')[1]?.split('## 配布先の復旧')[0] ?? '';
  if (!['通常のNode suite', 'リンク専用', 'require_escalated', 'テスト実行権限'].every((word) => permissions.includes(word))) {
    issues.push('リンク権限');
  }
  if (!['loopback', '外部通信の許可', '拒否'].every((word) => permissions.includes(word))) issues.push('通信権限');
  if (!['GUI', '対話デスクトップ', '許可'].every((word) => permissions.includes(word))) issues.push('GUI権限');
  return issues;
}

test('配布検証の段階と権限境界を条件別に案内する', async () => {
  const [agents, verification, resume, pkg] = await Promise.all([
    read('AGENTS.md'),
    read('.agents/skills/ataraxia-verify/references/verification.md'),
    read('.agents/skills/ataraxia-resume/references/resume-checks.md'),
    read('package.json'),
  ]);
  const stages = verification.split(/\r?\n/u).filter((line) => /^\| (全体|GUI検証|配布ビルド|配布スモーク) \|/u.test(line));
  assert.deepEqual(stages.map((line) => line.split('|')[1].trim()), ['全体', 'GUI検証', '配布ビルド', '配布スモーク']);
  const scripts = JSON.parse(pkg).scripts;
  assert.deepEqual(verificationContractIssues(verification, scripts), []);
  for (const [index, command] of ['test:all', 'test:ui', 'package:desktop', 'smoke:packaged-electron'].entries()) {
    assert.ok(stages[index].includes('npm run ' + command) && typeof scripts[command] === 'string', command);
  }
  assert.match(verification, /必須テスト成功後/u);
  assert.match(verification, /独立した.*一時/u);
  for (const boundary of ['require_escalated', 'loopback', '対話', '拒否']) assert.ok(verification.includes(boundary), boundary);
  for (const boundary of ['依存', '終了コード', '環境', '再実行']) assert.ok(resume.includes(boundary), boundary);
  for (const skill of ['ataraxia-gui', 'ataraxia-verify', 'ataraxia-docs', 'ataraxia-resume']) {
    assert.ok(agents.split(/\r?\n/u).some((line) => line.startsWith('| ') && line.includes('.agents/skills/' + skill + '/SKILL.md')), skill);
  }
});

test('検証指示の欠落と順序の誤りを検出する', async () => {
  const guide = await read('.agents/skills/ataraxia-verify/references/verification.md');
  const scripts = JSON.parse(await read('package.json')).scripts;
  // 旧契約の検証入口確認を同じ変異へ適用し、検出範囲を比較する。
  const legacyAccepts = (text) => ['test:all', 'test:all:links', 'test:ui', 'package:desktop'].every((command) =>
    hasNpmCommand(text, command));
  let legacyDetected = 0;
  for (const [before, after, issue] of [
    ['| 軽量 |', '| 欠落 |', '軽量'],
    ['| 局所 |', '| 欠落 |', '局所'],
    ['| 機能 |', '| 欠落 |', '機能'],
    ['影響不明', '省略', '全体'],
    ['npm run test:all:links', 'リンク検証省略', '全体'],
    ['npm run test:ui', 'npm run missing', 'GUI検証'],
    ['必須テスト成功後', '任意の時点', '配布前の検証'],
    ['独立した一時配布物', '標準配布物', '配布物の識別'],
    ['require_escalated', '権限指定なし', 'リンク権限'],
    ['外部通信の許可', '通信の許可', '通信権限'],
    ['対話デスクトップ', 'デスクトップ', 'GUI権限'],
  ]) {
    assert.ok(guide.includes(before), before);
    const mutated = guide.replace(before, after);
    if (!legacyAccepts(mutated)) legacyDetected++;
    assert.ok(verificationContractIssues(mutated, scripts).includes(issue), issue);
  }
  const lines = guide.split(/\r?\n/u);
  const a = lines.findIndex((line) => line.startsWith('| GUI検証 |'));
  const b = lines.findIndex((line) => line.startsWith('| 配布ビルド |'));
  [lines[a], lines[b]] = [lines[b], lines[a]];
  assert.ok(verificationContractIssues(lines.join('\n'), scripts).includes('GUI検証'));
  assert.equal(legacyDetected, 2);
});

test('失敗診断と清掃の参照は条件と所有境界を保持する', async () => {
  const [skill, diagnostics] = await Promise.all([
    read('.agents/skills/ataraxia-verify/SKILL.md'),
    read('.agents/skills/ataraxia-verify/references/safety-diagnostics.md'),
  ]);
  const route = skill.split(/\r?\n/u).find((line) => line.includes('references/safety-diagnostics.md'));
  assert.ok(route?.includes('loopback') && route.includes('清掃'));
  for (const terms of [['bind', 'worker', '終了コード'], ['GUID', '所有マーカー', '再解析', '既存データ']]) {
    assert.ok(terms.every((term) => diagnostics.includes(term)), terms.join(','));
  }
});

test('プロジェクト専用スキルは適用条件と共通指示への導線を持つ', async () => {
  const agents = await read('AGENTS.md');
  const names = ['ataraxia-gui', 'ataraxia-verify', 'ataraxia-docs', 'ataraxia-resume'];
  for (const name of names) {
    const location = `.agents/skills/${name}/SKILL.md`;
    const skill = await read(location);
    assert.ok(agents.includes(location), name + ' の適用条件を共通指示から参照する');
    const header = skill.match(new RegExp('^---\\r?\\nname: ' + name + '\\r?\\ndescription: ([^\\r\\n]+)\\r?\\n---', 'u'));
    assert.ok(header, name + ' のスキル定義が不正です');
    assert.ok(header[1].length <= 1024 && !/[<>]/u.test(header[1]) && !header[1].startsWith('[TODO:'));
    assert.ok(name.length < 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(name));
    assert.doesNotMatch(skill, /^\s*\[TODO:.*\]\s*$/mu);
    assert.match(skill, /適用条件/u);
    assert.match(skill, /適用しない/u);
    for (const [, target] of skill.matchAll(/\[[^\]]+\]\((references\/[\w-]+\.md)\)/gu)) {
      const reference = await read(`.agents/skills/${name}/${target}`);
      assert.ok(reference.trim().length > 0, name + ' の参照資料が空です');
    }
  }
  for (const boundary of ['docs/REQUIREMENTS.md', 'docs/DESIGN_PRINCIPLES.md',
    'docs/DEVELOPMENT_PLAN.md', 'require_escalated', 'npm run test:all:links']) {
    assert.ok(agents.includes(boundary), boundary + ' は共通指示に保持する');
  }
});

test('検証スキルは作業条件ごとの参照と実在する検証入口を案内する', async () => {
  const skill = await read('.agents/skills/ataraxia-verify/SKILL.md');
  const packageJson = JSON.parse(await read('package.json'));
  const routes = [
    ['verification.md', ['通常', 'GUI'], ['test:all', 'test:all:links', 'test:ui', 'package:desktop']],
    ['role-contracts.md', ['ロール', 'プロンプト'], []],
    ['core-evaluation.md', ['実モデル評価'], []],
  ];
  for (const [reference, conditions, commands] of routes) {
    const route = skill.split(/\r?\n/u).find((line) => line.includes('references/' + reference));
    assert.ok(route && conditions.every((condition) => route.includes(condition)), reference + ' の適用条件を案内する');
    const body = await read('.agents/skills/ataraxia-verify/references/' + reference);
    assert.ok(body.trim().length > 0);
    for (const command of commands) {
      assert.ok(hasNpmCommand(body, command), command + ' の検証入口を案内する');
      assert.equal(typeof packageJson.scripts[command], 'string', command + ' は実在する');
    }
  }
  const [role, evaluation] = await Promise.all([
    read('.agents/skills/ataraxia-verify/references/role-contracts.md'),
    read('.agents/skills/ataraxia-verify/references/core-evaluation.md'),
  ]);
  for (const boundary of ['system_prompt', 'workflow.roles', 'result']) assert.ok(role.includes(boundary));
  for (const evidence of ['seed', 'IntentMatrix', 'Verifier', 'Reporter']) assert.ok(evaluation.includes(evidence));
});

test('運用手順の共通指示へのリンクは実在する節を参照する', async () => {
  const agents = await read('AGENTS.md');
  const headings = new Set([...agents.matchAll(/^## (.+)$/gmu)].map(([, title]) => title.trim()));
  const targets = await Promise.all([
    'docs/SPECIFICATION.md', '.agents/skills/ataraxia-verify/references/verification.md',
    '.agents/skills/ataraxia-resume/SKILL.md', '.agents/skills/ataraxia-resume/references/resume-checks.md',
    '.agents/skills/ataraxia-gui/SKILL.md', '.agents/skills/ataraxia-docs/references/document-rules.md',
    '.agents/skills/ataraxia-docs/SKILL.md',
  ].map(async (file) => {
    const links = [...(await read(file)).matchAll(/\]\(((?:\.\.\/)+AGENTS\.md)#([^)]+)\)/gu)];
    assert.ok(links.length, file);
    for (const [, relative, anchor] of links) {
      assert.equal(path.posix.join(path.posix.dirname(file), relative), 'AGENTS.md', file);
      assert.ok(headings.has(anchor), file + ' の参照先 ' + anchor);
    }
    return new Set(links.map(([, , anchor]) => anchor));
  }));
  for (const [a, b] of [[0, 1], [0, 4], [2, 3], [5, 6]]) assert.ok([...targets[a]].some(id => targets[b].has(id)));
});

test('採番台帳は現行の管理資料と履歴上の割当を含む', async () => {
  const rows = [...(await read('docs/README.md')).matchAll(/^\| [^|]+ \| `([A-Z]+)-(N+)` \| [^|]+ \| `([A-Z]+)-(\d+)` \|$/gmu)];
  const ledger = new Map();
  for (const [, prefix, width, actual, digits] of rows) {
    assert.equal(actual, prefix);
    assert.equal(digits, String(Number(digits)).padStart(width.length, '0'));
    assert.ok(!ledger.has(prefix));
    ledger.set(prefix, Number(digits));
  }
  const sources = ['REQUIREMENTS', 'DESIGN_PRINCIPLES', 'ENGINEERING_KNOWLEDGE',
    'ARCHITECTURE_REDESIGN', 'LOCAL_AGENT_RUNTIME_RESEARCH', 'DEVELOPMENT_PLAN'];
  for (const name of sources) {
    const doc = await read('docs/' + name + '.md');
    for (const [, prefix, digits] of doc.matchAll(/^(?:#+ |\| )(REQ|POL|KNW|MIG|IMP|DEV)-(\d+)/gmu)) {
      assert.ok(ledger.get(prefix) >= Number(digits), name + ' ' + prefix + '-' + digits);
    }
  }
  // 削除された知見の番号も予約したままにする。
  assert.ok(ledger.get('KNW') >= 78);
});

test('再開とGUIの参照は実際の検証境界を案内する', async () => {
  const [resume, gui] = await Promise.all([
    read('.agents/skills/ataraxia-resume/references/resume-checks.md'),
    read('.agents/skills/ataraxia-gui/references/gui-rules.md'),
  ]);
  assert.match(resume, /scripts\/development-progress\.js/u);
  assert.match(resume, /指紋/u);
  assert.match(resume, /表外の作業記録/u);
  assert.match(gui, /CSS Grid/u);
  assert.doesNotMatch(gui, /DockPanel|StackPanel/u);
});

test('現行仕様の実モデル評価は撤去済みPowerShell入口を案内しない', async () => {
  const specification = await read('docs/SPECIFICATION.md');
  assert.equal(specification.includes('tests/run_koboldcpp_workflow_e2e.ps1 -CommandExecutionTask'), false);
  assert.ok(specification.includes('tests-node/run-koboldcpp-workflow-e2e.js --benchmark-file command-workflow-benchmark.json'));
});

test('移植性要求は共通基盤の優先とプラットフォーム依存資産の局所化を明記する', async () => {
  const requirements = await read('docs/REQUIREMENTS.md');
  const row = requirements.split(/\r?\n/u).find((line) => line.startsWith('| REQ-019 |'));
  assert.ok(row);
  for (const term of ['Electron', 'JavaScript', 'Python', 'PowerShell', '局所化']) assert.ok(row.includes(term), term);
  const specification = await read('docs/SPECIFICATION.md');
  assert.match(specification, /^\| REQ-019 \|/mu);
});

test('資料の相対リンクと見出し参照は実在する対象へ到達する', async () => {
  const root = new URL('../../', import.meta.url);
  const documents = ['AGENTS.md', 'README.md', 'tests/README.md', 'tests-node/EVIDENCE_RETENTION.md',
    'tests/data/core-review-candidates/replacement-review-notes-2026-12.md'];
  async function collect(directory) {
    for (const entry of await readdir(new URL(directory + '/', root), { withFileTypes: true })) {
      const file = directory + '/' + entry.name;
      if (entry.isDirectory()) await collect(file);
      else if (entry.isFile() && file.endsWith('.md')) documents.push(file);
    }
  }
  await collect('docs');
  const anchors = new Map();
  const links = [];
  for (const file of documents) {
    const headings = new Set();
    const counts = new Map();
    let fenced = false;
    for (const [index, line] of (await read(file)).split(/\r?\n/u).entries()) {
      if (/^\s*(?:\u0060{3}|~{3})/u.test(line)) { fenced = !fenced; continue; }
      if (fenced) continue;
      for (const [, anchor] of line.matchAll(/<a\s+id="([^"]+)"><\/a>/gu)) headings.add(anchor);
      assert.doesNotMatch(line, /\]\(\.\.\/runtime\//u, file + ':' + (index + 1) + ' 実行環境の証拠はパスとして記録する');
      const heading = /^#{1,6} (.+?)\s*#*\s*$/u.exec(line);
      if (heading) {
        const slug = heading[1].toLowerCase().replace(/<[^>]*>/gu, '')
          .replace(/[^\p{L}\p{M}\p{N}_ -]/gu, '').replaceAll(' ', '-');
        const count = counts.get(slug) ?? 0;
        counts.set(slug, count + 1);
        headings.add(count ? slug + '-' + count : slug);
      }
      for (const match of line.matchAll(/\[[^\]]*\]\(([^\s)]+)(?:\s+"[^"]*")?\)/gu)) {
        if (!/^(?:https?:|mailto:|data:)/iu.test(match[1])) links.push({ file, line: index + 1, href: match[1] });
      }
    }
    anchors.set(file, headings);
  }
  for (const { file, line, href } of links) {
    const [location, fragment] = href.split('#');
    const target = location ? path.posix.normalize(path.posix.join(path.posix.dirname(file), decodeURIComponent(location))) : file;
    await access(new URL(target, root)).catch(() => assert.fail(file + ':' + line + ' ' + href));
    if (fragment && anchors.has(target)) {
      assert.ok(anchors.get(target).has(decodeURIComponent(fragment)), file + ':' + line + ' ' + href);
    }
  }
});

test('改善IDは出典ごとの一覧で重複せず、同番号の資料境界を明記する', async () => {
  for (const file of ['docs/ARCHITECTURE_REDESIGN.md', 'docs/ELECTRON_GUI_IMPROVEMENT_HISTORY.md',
    'docs/LOCAL_AGENT_FRONTEND_RESEARCH_NON_ST.md']) {
    const content = await read(file);
    const ids = [...content.matchAll(/^\| (IMP-\d{3}) \|/gmu)].map((match) => match[1]);
    assert.ok(ids.length > 0, file);
    assert.equal(new Set(ids).size, ids.length, file);
    assert.match(content, /資料をまたぐ参照には資料名/u, file);
  }
});

test('有効な要求は仕様の対応表に一度ずつ現れ、安定IDの正本に重複がない', async () => {
  const sources = [
    ['docs/REQUIREMENTS.md', /^\| (REQ-\d{3}) \|/gmu],
    ['docs/DESIGN_PRINCIPLES.md', /^### (POL-\d{3}) /gmu],
    ['docs/ENGINEERING_KNOWLEDGE.md', /^\| (KNW-\d{3}) \|/gmu],
    ['docs/ARCHITECTURE_REDESIGN.md', /^\| (MIG-\d{2}) \|/gmu],
    ['docs/ARCHITECTURE_REDESIGN.md', /^\| (IMP-\d{3}) \|/gmu],
  ];
  for (const [file, pattern] of sources) {
    const ids = [...(await read(file)).matchAll(pattern)].map((match) => match[1]);
    assert.ok(ids.length > 0, file);
    assert.equal(new Set(ids).size, ids.length, file);
  }
  const requirements = await read('docs/REQUIREMENTS.md');
  const specification = await read('docs/SPECIFICATION.md');
  const correspondence = specification.split('## 要求と機能仕様の対応')[1];
  assert.ok(correspondence);
  const active = [...requirements.matchAll(/^\| (REQ-\d{3}) \|[^|]+\|([^|]+)\|/gmu)]
    .filter((match) => match[2].trim() !== '廃止').map((match) => match[1]);
  const mapped = [...correspondence.matchAll(/^\| (REQ-\d{3}) \|/gmu)].map((match) => match[1]);
  assert.deepEqual(mapped.sort(), active.sort());
  const catalog = specification.split('#### JSON構造カタログ')[1] ?? '';
  assert.match(specification, /<a id="json-contracts"><\/a>/u);
  assert.match(catalog, /^#### 共通検証規則とサイズ\r?$/mu);
});

test('宣言的要求と機能仕様は要求IDを介して成果と手順を分離する', async () => {
  const [requirements, specification] = await Promise.all([
    read('docs/REQUIREMENTS.md'), read('docs/SPECIFICATION.md'),
  ]);
  const developmentRequirements = requirements.split(/\r?\n/u)
    .filter((line) => /^\| REQ-00[89] \||^\| REQ-010 \|/u.test(line));
  assert.equal(developmentRequirements.length, 3);
  assert.doesNotMatch(developmentRequirements.join('\n'), /Pimpl/u);
  assert.match(specification, /^### 開発要求の適用手順\r?$/mu);
  const section = specification.split('### 開発要求の適用手順')[1].split(/\r?\n###? /u)[0];
  for (const id of ['REQ-008', 'REQ-009', 'REQ-010']) assert.ok(section.includes(id), id);
  assert.match(section, /Pimpl/u);
});

test('要求対応表の各参照は仕様本文の見出しへ解決できる', async () => {
  const specification = await read('docs/SPECIFICATION.md');
  const section = specification.split('## 要求と機能仕様の対応')[1].split(/\r?\n## /u)[0];
  const slug = (title) => title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}_ -]/gu, '').replaceAll(' ', '-');
  const headings = new Set([...specification.matchAll(/^#{2,3} ([^\r\n]+)\r?$/gmu)].map((match) => slug(match[1])));
  const rows = section.split(/\r?\n/u).filter((line) => /^\| REQ-\d{3} \|/u.test(line));
  assert.ok(rows.length > 0);
  for (const row of rows) {
    const links = [...row.matchAll(/\]\(#([^)]*)\)/gu)].map((match) => match[1]);
    assert.ok(links.length > 0, row);
    for (const link of links) assert.ok(headings.has(link), row);
  }
});

test('資料索引は現行資料を案内する', async () => {
  for (const directory of ['docs']) {
    const index = await read(directory + '/README.md');
    const entries = await readdir(new URL('../../' + directory + '/', import.meta.url), { withFileTypes: true });
    for (const entry of entries.filter((item) => item.isFile() && item.name.endsWith('.md') && item.name !== 'README.md')) {
      assert.ok(index.includes('](' + entry.name + ')'), directory + '/' + entry.name);
      await access(new URL('../../' + directory + '/' + entry.name, import.meta.url));
    }
  }
});

test('仕様書の目次は各節の見出しと対応する', async () => {
  const specification = await read('docs/SPECIFICATION.md');
  const start = specification.indexOf('## 目次');
  const bodyStart = specification.indexOf('## 用語定義', start);
  assert.ok(start >= 0 && bodyStart > start);
  const contents = specification.slice(start, bodyStart);
  const body = specification.slice(bodyStart);
  const headings = [...body.matchAll(/^#{2,3} ([^\r\n]+)\r?$/gmu)];
  for (const [, title] of headings) {
    const anchor = title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}_ -]/gu, '').replaceAll(' ', '-');
    assert.ok(contents.includes('[' + title + '](#' + anchor + ')'), title);
  }
});

test('資料の表は区切り行と各行の列数が一致する', async () => {
  for (const directory of ['docs']) {
    const entries = await readdir(new URL('../../' + directory + '/', import.meta.url), { withFileTypes: true });
    for (const entry of entries.filter((item) => item.isFile() && item.name.endsWith('.md'))) {
      const contents = await read(directory + '/' + entry.name);
      let columns = 0;
      for (const [index, line] of contents.split(/\r?\n/u).entries()) {
        if (/^\|\s*:?-+:?\s*\|/u.test(line)) {
          columns = line.split(/(?<!\\)\|/u).length;
        } else if (columns && line.startsWith('|')) {
          assert.equal(line.split(/(?<!\\)\|/u).length, columns, directory + '/' + entry.name + ':' + (index + 1));
        } else {
          columns = 0;
        }
      }
    }
  }
});

test('UI設計ガイドラインは共有資源と監査結果の改善経路を示す', async () => {
  const [guideline, plan] = await Promise.all([
    read('docs/DESIGN_PRINCIPLES.md'), read('docs/DEVELOPMENT_PLAN.md'),
  ]);
  const section = guideline.split('### UI設計ガイドライン')[1]?.split('\n### ')[0] ?? '';
  for (const reference of ['DESIGN_PRINCIPLES.md', 'styles.css', 'assets/ui-icons/', 'GUI_OPERATION_VERIFICATION.md']) {
    assert.ok(section.includes(reference), reference);
  }
  for (const heading of ['状態と配色', '配置と操作', '監査の実施', '改善の追跡']) {
    assert.ok(section.includes(`#### ${heading}`), heading);
  }
  assert.match(section, /未確認/u);
  assert.match(section, /DEVELOPMENT_PLAN\.md/u);
  assert.match(plan, /UI_DESIGN_GUIDELINES\.md|UI設計ガイドライン/u);
});

test('GUI設計方針は折りたたみの操作負荷と常時表示の判断を定義する', async () => {
  const [design, instructions] = await Promise.all([read('docs/DESIGN_PRINCIPLES.md'), read('AGENTS.md')]);
  assert.match(design, /### POL-019 折りたたみは操作負荷と認知負荷を比較して選ぶ/u);
  assert.match(design, /常時表示/u);
  assert.match(design, /認知負荷/u);
  assert.match(await read('.agents/skills/ataraxia-gui/references/gui-rules.md'), /POL-019/u);
});

test('GUI配置方針は関連操作の横並びと狭い幅での折り返しを定義する', async () => {
  const [design, instructions] = await Promise.all([read('docs/DESIGN_PRINCIPLES.md'), read('AGENTS.md')]);
  assert.match(design, /### POL-018 GUIの配置を利用可能幅に合わせて整理する/u);
  assert.match(design, /横並び/u);
  assert.match(design, /折り返し/u);
  assert.match(design, /キーボード/u);
  assert.match(instructions, /POL-018/u);
});

test('READMEのブランド画像参照は既存アセットに結び付き、変更時に検証される', async () => {
  const readme = await read('README.md');
  assert.match(readme, /assets\/branding\/ataraxia-greek-key-visual\.png/u);
  await Promise.all([
    access(new URL('../../assets/branding/ataraxia-greek-key-visual.png', import.meta.url)),
  ]);
});

test('仕様書はワークフローとロール結果の受け入れ済み動作を定義する', async () => {
  const [requirements, specification] = await Promise.all([
    read('docs/REQUIREMENTS.md'), read('docs/SPECIFICATION.md'),
  ]);
  assert.match(requirements, /\| REQ-012 \| 必須 \| 受け入れ済み \|[\s\S]*?各ロールの結果/u);
  assert.match(requirements, /\| REQ-013 \| 必須 \| 受け入れ済み \|[\s\S]*?最終回答/u);
  assert.match(specification, /\| ロール結果 \|/u);
  assert.match(specification, /role_text/u);
  assert.match(specification, /response_text/u);
  assert.match(specification, /回答本文と回答の操作ボタンの間に表示/u);
  assert.match(specification, /報告者の `response_text`/u);
});

test('設計方針はアイコンと文字ラベルの使い分けを定義する', async () => {
  const [design, instructions] = await Promise.all([read('docs/DESIGN_PRINCIPLES.md'), read('AGENTS.md')]);
  assert.match(design, /### POL-012 アイコンと文字ラベルを使い分ける/u);
  assert.match(design, /会話パネルの常用操作はアイコン単独を優先/u);
  assert.match(design, /入力欄や送信済みメッセージを含む各操作で、可能な限り共通アイコンボタンを優先する/u);
  assert.match(design, /意味の伝わりにくさを共通ツールチップで補う/u);
  assert.match(design, /ツールチップはホバーとキーボードフォーカスで即時表示し、アイコン単独の操作には常にアクセシブルな名前を付ける/u);
  assert.match(design, /入力補助、回答操作、添付操作にも同じ基準を適用する/u);
  assert.match(design, /破壊的操作/u);
  assert.match(design, /AutomationProperties/u);
  assert.match(design, /assets\/ui-icons\//u);
  assert.match(instructions, /\bPOL-012\b/u);
});

test('会話アイコンの通常背景は設計方針とGUI指針で透過に統一する', async () => {
  const [design, guidelines] = await Promise.all([
    read('docs/DESIGN_PRINCIPLES.md'), read('docs/DESIGN_PRINCIPLES.md'),
  ]);
  const policy = design.split('### POL-012 ')[1].split('### POL-013 ')[0];
  assert.match(policy, /会話パネル.*アイコンボタン.*通常時.*背景.*透過/u);
  assert.match(guidelines, /会話パネル.*アイコンボタン.*通常時.*背景.*透過/u);
});

test('設計方針はGUI操作の最終状態までヘッドレスで検証する', async () => {
  const [design, instructions, validation] = await Promise.all([
    read('docs/DESIGN_PRINCIPLES.md'), read('AGENTS.md'), read('docs/DEVELOPMENT_EXECUTION_HISTORY.md'),
  ]);
  assert.match(design, /### POL-013 GUI変更は操作から結果まで検証する/u);
  assert.match(design, /最終状態まで検証/u);
  assert.match(design, /未検証経路を記録/u);
  assert.match(await read('.agents/skills/ataraxia-gui/references/gui-rules.md'), /\bPOL-013\b/u);
  const section = validation.split('<a id="gui-headless-validation-plan"></a>')[1]?.split('<a id="mcp-stdio-plan"></a>')[0] ?? '';
  assert.match(section, /presentation/u);
  assert.match(section, /未解決の検証漏れ/u);
});

test('GUI不具合方針は検出漏れを共通部品のテストまで閉じる', async () => {
  const [design, instructions, validation] = await Promise.all([
    read('docs/DESIGN_PRINCIPLES.md'), read('AGENTS.md'), read('docs/DEVELOPMENT_EXECUTION_HISTORY.md'),
  ]);
  assert.match(design, /POL-014 GUI不具合は検出漏れまで閉じる/u);
  assert.match(design, /同じ操作経路/u);
  assert.match(design, /共有コントロール/u);
  assert.match(await read('.agents/skills/ataraxia-gui/references/gui-rules.md'), /\bPOL-014\b/u);
  const section = validation.split('<a id="gui-headless-validation-plan"></a>')[1]?.split('<a id="mcp-stdio-plan"></a>')[0] ?? '';
  assert.match(section, /既知の未検証項目は受け入れを停止する/u);
});

test('開発知見は安定IDと根拠・設計・検証を持つ表で管理する', async () => {
  const knowledge = await read('docs/ENGINEERING_KNOWLEDGE.md');
  assert.match(knowledge, /\| ID \| 分類 \| 知見・観察 \| 適用条件・根拠 \| 設計への反映 \| 検証方法 \| 関連箇所 \|/u);
  const ids = [...knowledge.matchAll(/^\| (KNW-\d{3}) \|/gmu)].map((match) => match[1]);
  assert.ok(ids.length > 0);
  assert.equal(new Set(ids).size, ids.length);
});

test('類似製品調査は判断理由と出典の不確実性を記録する', async () => {
  const research = await read('docs/LOCAL_AGENT_FRONTEND_RESEARCH_NON_ST.md');
  assert.match(research, /調査結果と採否の記録方針/u);
  assert.match(research, /採用・保留・不採用の判断/u);
  assert.match(research, /公式資料で確認できない場合/u);
});
