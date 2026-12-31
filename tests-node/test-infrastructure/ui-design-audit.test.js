import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { readUiSourceFingerprint } from '../../scripts/audit-ui-design.js';
import { evaluateUiDesignAudit, evaluateUiSurfaceAudit, inspectUiStyleContracts, UI_DESIGN_RULES, UI_AUDIT_SURFACES, UI_RULE_OBSERVATIONS, computeUiSourceFingerprint, parseUiAuditArguments } from '../../scripts/audit-ui-design.js';

test('UI監査指紋は実装と機械契約を対象とし説明資料を読み取らない', async () => {
  const root = path.resolve('synthetic-ui-root');
  const files = new Map([
    ['src/electron/view.js', 'view'], ['assets/ui-icons/icon.svg', 'icon'], ['locales/ja.json', 'locale'],
    ['scripts/ui-design-rules.js', 'rules'], ['tests-node/contracts/ui-operation-contracts.json', 'contract'],
  ]);
  const directories = new Map([['src/electron', 'view.js'], ['assets/ui-icons', 'icon.svg'], ['locales', 'ja.json']]);
  const relative = file => path.relative(root, file).replaceAll('\\', '/');
  const io = {
    readdir: async dir => {
      const name = directories.get(relative(dir));
      assert.ok(name, relative(dir));
      return [{ name, isDirectory: () => false, isFile: () => true }];
    },
    readFile: async file => {
      const name = relative(file);
      assert.ok(files.has(name), name);
      return files.get(name);
    },
  };
  const first = await readUiSourceFingerprint(root, io);
  files.set('scripts/ui-design-rules.js', 'changed rules');
  assert.notEqual(await readUiSourceFingerprint(root, io), first);
  files.set('scripts/ui-design-rules.js', 'rules');
  files.set('src/electron/view.js', 'changed view');
  assert.notEqual(await readUiSourceFingerprint(root, io), first);
});

test('共有CSSの合成変異を代表規則と全規則の両方で検出する', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  const baseline = inspectUiStyleContracts(css);
  assert.ok(baseline.every((entry) => entry.passed));
  const mutations = [
    ['icon-button-border', 'button.ui-button.icon-button { border: 2px solid red; }'],
    ['settings-search-sticky', '#settings-search-area { position: static; top: 0; }'],
    ['project-row-hover', '.project-panel-list-row:is(:hover, :focus-within) { background: red; }'],
    ['project-actions-visibility', '.project-row .project-actions-trigger { opacity: 1; }'],
    ['stable-state-layout', '.synthetic-row:hover { padding: 8px; }'],
  ];
  for (const [rule, declaration] of mutations) {
    const checks = inspectUiStyleContracts(css + '\n' + declaration);
    assert.equal(checks.find((entry) => entry.rule === rule)?.passed, false, rule);
    assert.equal(checks.some((entry) => !entry.passed), true, rule);
  }
});

test('ホバーとフォーカスで配置を変えるCSS宣言を検出する', () => {
  const check = (css) => inspectUiStyleContracts(css).find((item) => item.rule === 'stable-state-layout').passed;
  assert.equal(check('.row:hover { background: red; }'), true);
  assert.equal(check('.row:hover { padding: 8px; }'), false);
  assert.equal(check('.row:focus-within { width: 200px; }'), false);
  assert.equal(check('.row:hover { border-width: 0; }'), true);
  assert.equal(check('.row:hover { border-width: 2px; }'), false);
  assert.equal(check('.skip-navigation-link:not(:focus-visible) { width: 1px; }'), true);
  assert.equal(check('.skip-navigation-link:not(:focus-visible), .row:focus-visible { width: 1px; }'), false);
  assert.equal(check('/* .row:hover { width: 200px; } */'), true);
});

test('UI監査の描画証拠指定は単一の明示パスだけを受け付ける', () => {
  assert.deepEqual(parseUiAuditArguments([]), {});
  assert.deepEqual(parseUiAuditArguments(['--render-evidence', 'evidence.json']), { renderEvidence: 'evidence.json' });
  for (const args of [['--render-evidence'], ['--render-evidence', '--other'], ['unknown'],
    ['--render-evidence', 'a', 'b']]) assert.throws(() => parseUiAuditArguments(args));
});

const completeSurfaces = () => UI_AUDIT_SURFACES.flatMap((screen) => UI_DESIGN_RULES.map((rule) => ({
  screen, rule, status: '適合', evidence: '対象画面の検証結果',
  observations: UI_RULE_OBSERVATIONS[rule].map((dimension) => ({ dimension, evidence: '対象状態の検証結果' })),
})));

test('規則全体の適合は同じ規則の未確認画面と両立しない', () => {
  const fingerprint = 'a'.repeat(64);
  const surfaces = completeSurfaces();
  surfaces[0] = { ...surfaces[0], status: '未確認', reason: '未測定', next_action: '測定する' };
  const report = { reviewed: '2026-12-18', next_review: '2027-01-18', source_fingerprint: fingerprint,
    surface_checks: surfaces, checks: UI_DESIGN_RULES.map((rule) => ({ rule, status: '適合', evidence: '測定' })) };
  assert.throws(() => evaluateUiDesignAudit(report, '2026-12-18', fingerprint));
});

test('画面別UI監査は欠落・重複・未確認を完了にしない', () => {
  const checks = completeSurfaces();
  assert.equal(evaluateUiSurfaceAudit(checks).complete, true);
  assert.throws(() => evaluateUiSurfaceAudit(checks.slice(1)));
  assert.throws(() => evaluateUiSurfaceAudit([...checks, checks[0]]));
  const pending = structuredClone(checks);
  pending[0] = { ...pending[0], status: '未確認', reason: '狭幅未確認', next_action: '狭幅で確認' };
  assert.deepEqual(evaluateUiSurfaceAudit(pending).pending, ['projects/layout']);
  assert.equal(evaluateUiSurfaceAudit(pending).complete, false);
});

test('画面別適合は規則ごとの状態と個別証拠をすべて要求する', () => {
  const checks = completeSurfaces();
  checks[0].observations.pop();
  assert.throws(() => evaluateUiSurfaceAudit(checks));
  const duplicate = completeSurfaces();
  duplicate[0].observations[0] = duplicate[0].observations[1];
  assert.throws(() => evaluateUiSurfaceAudit(duplicate));
  const empty = completeSurfaces();
  empty[0].observations[0].evidence = '';
  assert.throws(() => evaluateUiSurfaceAudit(empty));
  const allExcluded = completeSurfaces();
  allExcluded[0].observations = allExcluded[0].observations.map(({ dimension }) => ({ dimension, not_applicable_reason: '対象外' }));
  assert.throws(() => evaluateUiSurfaceAudit(allExcluded));
});

test('必須画面や規則の全件を対象外にして監査を完了できない', () => {
  const screenExcluded = completeSurfaces().map((check) => check.screen === 'settings'
    ? { screen: check.screen, rule: check.rule, status: '対象外', reason: '対象なし' } : check);
  assert.throws(() => evaluateUiSurfaceAudit(screenExcluded));
  const ruleExcluded = completeSurfaces().map((check) => check.rule === 'layout'
    ? { screen: check.screen, rule: check.rule, status: '対象外', reason: '対象なし' } : check);
  assert.throws(() => evaluateUiSurfaceAudit(ruleExcluded));
  const fingerprint = 'a'.repeat(64);
  const report = { reviewed: '2026-12-18', next_review: '2027-01-18', source_fingerprint: fingerprint,
    surface_checks: completeSurfaces(), checks: UI_DESIGN_RULES.map((rule) => rule === 'layout'
      ? { rule, status: '対象外', reason: '対象なし' } : { rule, status: '適合', evidence: '測定' }) };
  assert.throws(() => evaluateUiDesignAudit(report, '2026-12-18', fingerprint));
});

test('UI監査は対象変更後の古い証拠を再確認対象にする', () => {
  const first = computeUiSourceFingerprint([{ path: 'a.css', content: 'a' }, { path: 'b.svg', content: 'b' }]);
  assert.equal(first, computeUiSourceFingerprint([{ path: 'b.svg', content: 'b' }, { path: 'a.css', content: 'a' }]));
  assert.equal(computeUiSourceFingerprint([{ path: 'a.css', content: 'a\r\nb' }]),
    computeUiSourceFingerprint([{ path: 'a.css', content: 'a\nb' }]));
  const changed = computeUiSourceFingerprint([{ path: 'a.css', content: 'changed' }, { path: 'b.svg', content: 'b' }]);
  const report = { reviewed: '2026-12-18', next_review: '2027-01-18', source_fingerprint: first, surface_checks: completeSurfaces(),
    checks: UI_DESIGN_RULES.map((rule) => ({ rule, status: '適合', evidence: '実画面確認' })) };
  assert.equal(evaluateUiDesignAudit(report, '2026-12-18', first).complete, true);
  assert.equal(evaluateUiDesignAudit(report, '2026-12-18', changed).stale, true);
  assert.equal(evaluateUiDesignAudit(report, '2026-12-18', changed).complete, false);
  assert.throws(() => evaluateUiDesignAudit({ ...report, source_fingerprint: '' }, '2026-12-18', first));
});

test('UI監査は未確認と期限超過を合格扱いしない', () => {
  const fingerprint = 'a'.repeat(64);
  const report = { reviewed: '2026-12-18', next_review: '2027-01-18', source_fingerprint: fingerprint, surface_checks: completeSurfaces(), checks:
    UI_DESIGN_RULES.map((rule) => rule === 'theme'
      ? { rule, status: '未確認', reason: '実画面未確認', next_action: '両テーマで確認' }
      : { rule, status: '適合', evidence: '非表示GUI結果' }) };
  const result = evaluateUiDesignAudit(report, '2027-01-19', fingerprint);
  assert.equal(result.overdue, true);
  assert.equal(result.complete, false);
  assert.deepEqual(result.pending, ['theme']);
});

test('UI監査は必須規則の欠落と不正な日付を拒否する', () => {
  const source_fingerprint = 'a'.repeat(64);
  assert.throws(() => evaluateUiDesignAudit({ reviewed: '2026-12-18', next_review: '2027-01-18', source_fingerprint, checks: [] }, '2026-12-18', source_fingerprint));
  assert.throws(() => evaluateUiDesignAudit({ reviewed: '2026-02-30', next_review: '2027-01-18', source_fingerprint, checks: [] }, '2026-12-18', source_fingerprint));
});

test('UI監査は根拠のない適合と重複規則を拒否する', () => {
  const source_fingerprint = 'a'.repeat(64);
  const report = { reviewed: '2026-12-18', next_review: '2027-01-18', source_fingerprint, checks: [
    { rule: 'layout', status: '適合' }, { rule: 'layout', status: '適合', evidence: 'test' },
  ] };
  assert.throws(() => evaluateUiDesignAudit(report, '2026-12-18', source_fingerprint));
});

test('UI監査は共有CSSのアイコン枠と設定検索の固定領域を検査する', () => {
  const css = 'button.ui-button.icon-button { border: 0; padding: 0; } #settings-search-area { position: sticky; top: 0; }'
    + ' #conversation-panel button.ui-button.icon-button:not(:hover):not(:active) { background: transparent; }'
    + ' #conversation-panel button.ui-button.icon-button:not(:hover):not(:active):not(:disabled) { color: var(--primary-text); }'
    + ' .project-panel-list-row:is(:hover, :focus-within) { background: var(--icon-hover); } .project-row .project-accordion-trigger:hover { background: transparent; }'
    + ' .project-row .project-actions-trigger { opacity: 0; } .project-row:is(:hover, :focus-within) :is(.project-quick-create-session, .project-actions-trigger) { opacity: 1; }'
    + ' textarea.ui-textarea { background: var(--drawer); color: var(--primary-text); }';
  assert.deepEqual(inspectUiStyleContracts(css).filter((check) => !check.passed), []);
  assert.deepEqual(inspectUiStyleContracts(css.replace('sticky', 'static'))
    .filter((check) => !check.passed).map((check) => check.rule), ['settings-search-sticky']);
  assert.deepEqual(inspectUiStyleContracts(css.replace('opacity: 0;', 'opacity: 1;'))
    .filter((check) => !check.passed).map((check) => check.rule), ['project-actions-visibility']);
});

test('CSS宣言の監査はコメントや別セレクターの偽の適合を拒否する', () => {
  const css = '/* button.ui-button.icon-button { border: 0; } */'
    + ' .otherbutton.ui-button.icon-button { border: 0; }'
    + ' /* #settings-search-area { position: sticky; top: 0; } */';
  const checks = inspectUiStyleContracts(css);
  assert.equal(checks.find((check) => check.rule === 'icon-button-border').passed, false);
  assert.equal(checks.find((check) => check.rule === 'settings-search-sticky').passed, false);
});

test('会話アイコンの通常背景と有効時の前景は実際の対象宣言を監査する', () => {
  const normal = '#conversation-panel button.ui-button.icon-button:not(:hover):not(:active)';
  const enabled = normal + ':not(:disabled)';
  const css = normal + ' { background: transparent; } ' + enabled + ' { color: var(--primary-text); }';
  const check = (source) => inspectUiStyleContracts(source).find((item) => item.rule === 'conversation-icon-transparency')?.passed;
  assert.equal(check(css), true);
  assert.equal(check(css.replace('background: transparent', 'background: red')), false);
  assert.equal(check(css.replace('var(--primary-text)', 'black')), false);
  assert.equal(check('/* ' + css + ' */'), false);
});

test('同じセレクターの後続宣言による変更も検出する', () => {
  const css = '#settings-search-area, .other { position: sticky; top: 0; }'
    + ' #settings-search-area { position: static; }';
  assert.equal(inspectUiStyleContracts(css).find((check) => check.rule === 'settings-search-sticky').passed, false);
});

test('条件付き規則や文字列内の宣言を常時適用の根拠にしない', () => {
  for (const css of [
    '@media (min-width: 10000px) { #settings-search-area { position: sticky; top: 0; } }',
    '@supports (display: grid) { #settings-search-area { position: sticky; top: 0; } }',
    '#settings-search-area { content: "x; position: sticky; top: 0;"; }',
  ]) {
    assert.equal(inspectUiStyleContracts(css).find((check) => check.rule === 'settings-search-sticky').passed, false);
  }
});

test('UI監査は定期実行と共有資源変更時に起動する', async () => {
  const workflow = await readFile(new URL('../../.github/workflows/ui-design-audit.yml', import.meta.url), 'utf8');
  assert.match(workflow, /schedule:/u);
  assert.match(workflow, /pull_request:/u);
  assert.match(workflow, /npm run audit:ui/u);
  assert.match(workflow, /runs-on: windows-latest/u);
  assert.match(workflow, /npm run test:ui/u);
  assert.match(workflow, /scripts\/audit-ui-\*\.js/u);
  assert.match(workflow, /scripts\/settings-interaction-evidence\.js/u);
});
