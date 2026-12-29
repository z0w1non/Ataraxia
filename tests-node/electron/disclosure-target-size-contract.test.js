import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('details summaryと可視buttonの44 CSS px最低高をGUI smokeが実矩形で測定する', async () => {
  const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.ok(/(?:^|\n)summary\.ui-disclosure-trigger\s*\{[^}]*box-sizing:\s*border-box;[^}]*min-height:\s*2\.75rem;/u.test(styles),
    '共通のDisclosure summaryに44 CSS px以上の操作領域を与えてください');
  assert.ok(/button\.ui-button,\s*input\.ui-input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\):not\(\[type="range"\]\),\s*select\.ui-select,\s*textarea\.ui-textarea\s*\{[^}]*min-height:\s*var\(--control-height\);/u.test(styles),
    '共有buttonの最低高44 CSS pxを保ってください');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const audit = await readFile(new URL('../../src/electron/gui-smoke-target-audit.js', import.meta.url), 'utf8');
  assert.ok(/disclosureTargetAudit/u.test(main), '実DOM上のDisclosure操作領域を計測してください');
  assert.match(main, /inspectGuiTargetView\.toString\(\)/u, '表示版と非表示版は共有監査を使ってください');
  assert.match(main, /assessGuiTargetAudit\(result\.targetAudit\)/u, '非表示版の合否にも反映してください');
  assert.match(audit, /\{ width, height \} = element\.getBoundingClientRect\(\)/u, '描画後の矩形を測定してください');
  assert.match(audit, /querySelectorAll\('summary, button\[aria-expanded\], \[role="button"\]\[aria-expanded\]'\)/u,
    'native summaryとARIA disclosure buttonの両方を実DOM監査してください');
  assert.match(audit, /candidateCount:\s*candidates\.length, count:\s*disclosures\.length/u,
    '開示候補が存在しない場合と候補が画面上で見えていない場合を分けてください');
  assert.ok(/disclosureTargetsMeetMinimumSize/u.test(main), '小さすぎる標的をGUI smokeの合否へ含めてください');
  assert.match(main, /disclosureTargetsMeetMinimumSize:\s*accessibleNameAudit\.disclosureTargetAudit\.mainView\.count\s*>\s*0[\s\S]{0,300}mainView\.undersizedCount\s*===\s*0[\s\S]{0,160}settingsView\.undersizedCount\s*===\s*0/u,
    '主画面の実開示操作を必須にし、設定画面は存在する開示だけ寸法判定してください');
  assert.ok(/buttonTargetAudit/u.test(main), '全可視buttonの実寸監査を主画面と設定画面の両方で行ってください');
  assert.ok(/buttonTargetsMeetMinimumSize/u.test(main), '小さなbuttonをGUI smokeの合否へ含めてください');
  assert.ok(/checkboxLabelTargetAudit/u.test(main), 'visualが小さいcheckboxでもlabel全体の実操作矩形を測定してください');
  assert.ok(/checkboxLabelTargetsMeetMinimumSize/u.test(main), 'checkbox labelの小さな操作領域をGUI smokeの合否へ含めてください');
  assert.ok(/formControlTargetAudit/u.test(main), 'select・text input・textareaの実矩形を画面別に測定してください');
  assert.ok(/formControlTargetsMeetMinimumSize/u.test(main), '小さなフォーム操作領域をGUI smokeの合否へ含めてください');
  for (const selector of ['#project-list label.ui-label', '#model-profile-editor-form fieldset label.ui-label', '#command-approval-list label.ui-label']) {
    const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    assert.ok(new RegExp(`${escapedSelector}\\s*\\{[^}]*min-height:\\s*2\\.75rem`, 'u').test(styles),
      `${selector}に44 CSS pxのclickable label領域を与えてください`);
  }
  assert.ok(/#settings-panel label\.ui-label:has\(> input\.ui-input\[type="checkbox"\]\)\s*\{[^}]*min-height:\s*44px;/u.test(styles),
    '設定のチェックボックスは文字高でなく共通44 CSS px領域を確保してください');
  assert.ok(/#model-profile-media-types label\.ui-label\s*\{[^}]*min-width:\s*44px;/u.test(styles),
    'メディアの入力能力checkboxのlabelにも44 CSS px以上の横方向操作領域を確保してください');
  const report = await readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8');
  assert.ok(/disclosureTargets/u.test(report), 'レポートへ要約済みの標的寸法を保存してください');
  assert.ok(/buttonTargets/u.test(report), 'レポートへ可視button寸法を保存してください');
  assert.ok(/formControlTargets/u.test(report), 'レポートへ可視フォーム操作寸法を保存してください');
});

test('会話取込radioの選択肢全体を44 CSS px以上の共有操作標的にする', async () => {
  const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  const rule = styles.match(/#conversation-import-choice-options label\.ui-label\s*\{([^}]+)\}/u)?.[1] ?? '';
  assert.match(rule, /align-items:\s*center/u);
  assert.match(rule, /min-height:\s*2\.75rem/u,
    'radio本体を小さく保ったまま選択肢label全体へ44 CSS pxの操作領域を与えてください');
});

test('ダイアログ内のcheckboxとradio選択肢も44 CSS px以上にする', async () => {
  const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  const rule = styles.match(/dialog\.ui-dialog label\.ui-label:has\(> input\.ui-input\[type="checkbox"\]\),\s*dialog\.ui-dialog label\.ui-label:has\(> input\.ui-input\[type="radio"\]\)\s*\{([^}]+)\}/u)?.[1] ?? '';
  assert.match(rule, /min-height:\s*2\.75rem/u, '選択肢全体の操作標的高さを確保してください');
});

test('Disclosureのmarkerは共有SVGで描画し、hover・押下・open状態を共通化する', async () => {
  const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(styles, /summary\.ui-disclosure-trigger\s*\{[^}]*list-style:\s*none/u,
    'Chromium標準markerを隠し共有markerの領域を確保してください');
  assert.match(styles, /summary\.ui-disclosure-trigger::-webkit-details-marker\s*\{[^}]*display:\s*none/u,
    'WebKit markerも非表示にしてください');
  assert.match(styles, /summary\.ui-disclosure-trigger::before\s*\{[^}]*mask-image:\s*url\("\.\.\/\.\.\/assets\/ui-icons\/chevron-right\.svg"\)/u,
    'chevron-right.svgを共有の開閉iconに使ってください');
  assert.match(styles, /summary\.ui-disclosure-trigger::before\s*\{[^}]*background-color:\s*var\(--icon/u,
    'markerの色をテーマの意味色から取得してください');
  assert.match(styles, /details\.ui-disclosure\[open\]\s*>\s*summary\.ui-disclosure-trigger::before\s*\{[^}]*transform:\s*rotate\(90deg\)/u,
    'Disclosure状態を開いた向きで表してください');
  assert.match(styles, /summary\.ui-disclosure-trigger:hover\s*\{[^}]*background:\s*var\(--icon-hover/u,
    'ポインターhoverを共有の完成色で表してください');
  assert.match(styles, /summary\.ui-disclosure-trigger\s*\{[^}]*transition:\s*background-color\s+200ms\s+ease,\s*color\s+200ms\s+ease/u,
    '設定navigation hoverは最低200msの完成色fadeで安定して見せてください');
  assert.match(styles, /summary\.ui-disclosure-trigger:active\s*\{[^}]*background:\s*var\(--panel/u,
    '押下状態を共有の完成色で表してください');
  assert.match(styles, /@media\s*\(prefers-reduced-motion:\s*reduce\)/u,
    'OSの動きを減らす設定ではmarker遷移を抑制してください');
  assert.match(styles, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?summary\.ui-disclosure-trigger\s*\{\s*transition-duration:\s*0s/u,
    '動きを減らす設定ではsummary hover遷移も即時にしてください');
  assert.match(styles, /\.archived-session-dialog\s*\{[^}]*width:\s*min\(38rem,\s*calc\(100vw\s*-\s*2rem\)\)/u,
    'アーカイブ一覧は通常セッション領域と独立した画面内dialogで表示してください');
});
