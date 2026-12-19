import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');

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
  const catalog = await read('docs/JSON_CONTRACTS.md');
  assert.match(specification, /\]\(JSON_CONTRACTS\.md\)/u);
  assert.match(catalog, /^## 共通検証規則とサイズ\r?$/mu);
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

test('資料索引は現行資料と個別作業の履歴を案内する', async () => {
  for (const directory of ['docs', 'docs/tasks']) {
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
  for (const directory of ['docs', 'docs/tasks']) {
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
    read('docs/UI_DESIGN_GUIDELINES.md'), read('docs/DEVELOPMENT_PLAN.md'),
  ]);
  for (const reference of ['DESIGN_PRINCIPLES.md', 'styles.css', 'assets/ui-icons/', 'GUI_OPERATION_VERIFICATION.md']) {
    assert.ok(guideline.includes(reference), reference);
  }
  for (const heading of ['状態と配色', '配置と操作', '監査の実施', '改善の追跡']) {
    assert.ok(guideline.includes(`## ${heading}`), heading);
  }
  assert.match(guideline, /未確認/u);
  assert.match(guideline, /DEVELOPMENT_PLAN\.md/u);
  assert.match(plan, /UI_DESIGN_GUIDELINES\.md/u);
});

test('GUI設計方針は折りたたみの操作負荷と常時表示の判断を定義する', async () => {
  const [design, instructions] = await Promise.all([read('docs/DESIGN_PRINCIPLES.md'), read('AGENTS.md')]);
  assert.match(design, /### POL-019 折りたたみは操作負荷と認知負荷を比較して選ぶ/u);
  assert.match(design, /常時表示/u);
  assert.match(design, /認知負荷/u);
  assert.match(instructions, /POL-019/u);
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
  const [readme, legacyGuide] = await Promise.all([read('README.md'), read('docs/LEGACY_WPF_GUIDE.md')]);
  assert.match(readme, /assets\/branding\/ataraxia-greek-key-visual\.png/u);
  assert.match(legacyGuide, /^# 旧WPF版の案内/u);
  assert.match(legacyGuide, /\.\.\/assets\/splash\/ataraxia-project-cover\.png/u);
  await Promise.all([
    access(new URL('../../assets/branding/ataraxia-greek-key-visual.png', import.meta.url)),
    access(new URL('../../assets/splash/ataraxia-project-cover.png', import.meta.url)),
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
  assert.match(specification, /報告者の本文には最終回答/u);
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
  assert.match(instructions, /会話パネルの操作は可能な限りアイコン単独を優先/u);
  assert.match(instructions, /共通ツールチップとアクセシブルな名前/u);
});

test('会話アイコンの通常背景は設計方針とGUI指針で透過に統一する', async () => {
  const [design, guidelines] = await Promise.all([
    read('docs/DESIGN_PRINCIPLES.md'), read('docs/UI_DESIGN_GUIDELINES.md'),
  ]);
  const policy = design.split('### POL-012 ')[1].split('### POL-013 ')[0];
  assert.match(policy, /会話パネル.*アイコンボタン.*通常時.*背景.*透過/u);
  assert.match(guidelines, /会話パネル.*アイコンボタン.*通常時.*背景.*透過/u);
});

test('設計方針はGUI操作の最終状態までヘッドレスで検証する', async () => {
  const [design, instructions, validation] = await Promise.all([
    read('docs/DESIGN_PRINCIPLES.md'), read('AGENTS.md'), read('docs/GUI_HEADLESS_VALIDATION_PLAN.md'),
  ]);
  assert.match(design, /### POL-013 GUI変更は操作から結果まで検証する/u);
  assert.match(design, /最終状態まで検証/u);
  assert.match(design, /未検証経路を記録/u);
  assert.match(instructions, /単体テストはヘッドレスで実行する/u);
  assert.match(instructions, /実DOMイベントを操作し/u);
  assert.match(validation, /presentation/u);
  assert.match(validation, /未解決の検証漏れ/u);
});

test('GUI不具合方針は検出漏れを共通部品のテストまで閉じる', async () => {
  const [design, instructions, validation] = await Promise.all([
    read('docs/DESIGN_PRINCIPLES.md'), read('AGENTS.md'), read('docs/GUI_HEADLESS_VALIDATION_PLAN.md'),
  ]);
  assert.match(design, /POL-014 GUI不具合は検出漏れまで閉じる/u);
  assert.match(design, /同じ操作経路/u);
  assert.match(design, /共有コントロール/u);
  assert.match(instructions, /POL-014に従い/u);
  assert.match(validation, /既知の未検証項目は受け入れを停止する/u);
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
