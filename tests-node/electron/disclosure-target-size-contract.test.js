import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('details summaryと可視buttonの44 CSS px最低高をGUI smokeが実矩形で測定する', async () => {
  const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.ok(/(?:^|\n)summary\s*\{[^}]*box-sizing:\s*border-box;[^}]*min-height:\s*2\.75rem;/u.test(styles),
    '共通のDisclosure summaryに44 CSS px以上の操作領域を与えてください');
  assert.ok(/button,\s*textarea\s*\{[^}]*min-height:\s*2\.75rem;/u.test(styles),
    '共有buttonの最低高44 CSS pxを保ってください');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(/disclosureTargetAudit/u.test(main), '実DOM上のDisclosure操作領域を計測してください');
  assert.ok(/getBoundingClientRect\(\)\.height/u.test(main), 'CSS規則だけでなく描画後の矩形高を測定してください');
  assert.ok(/disclosureTargetsMeetMinimumSize/u.test(main), '小さすぎる標的をGUI smokeの合否へ含めてください');
  assert.ok(/buttonTargetAudit/u.test(main), '全可視buttonの実寸監査を主画面と設定画面の両方で行ってください');
  assert.ok(/buttonTargetsMeetMinimumSize/u.test(main), '小さなbuttonをGUI smokeの合否へ含めてください');
  assert.ok(/checkboxLabelTargetAudit/u.test(main), 'visualが小さいcheckboxでもlabel全体の実操作矩形を測定してください');
  assert.ok(/checkboxLabelTargetsMeetMinimumSize/u.test(main), 'checkbox labelの小さな操作領域をGUI smokeの合否へ含めてください');
  assert.ok(/formControlTargetAudit/u.test(main), 'select・text input・textareaの実矩形を画面別に測定してください');
  assert.ok(/formControlTargetsMeetMinimumSize/u.test(main), '小さなフォーム操作領域をGUI smokeの合否へ含めてください');
  for (const selector of ['#project-list label', '#model-profile-editor-form fieldset label', '#command-approval-list label']) {
    const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    assert.ok(new RegExp(`${escapedSelector}\\s*\\{[^}]*min-height:\\s*2\\.75rem`, 'u').test(styles),
      `${selector}に44 CSS pxのclickable label領域を与えてください`);
  }
  assert.ok(/#settings-panel label:has\(> input\[type="checkbox"\]\)\s*\{[^}]*min-height:\s*44px;/u.test(styles),
    '設定のチェックボックスは文字高でなく共通44 CSS px領域を確保してください');
  assert.ok(/#model-profile-media-types label\s*\{[^}]*min-width:\s*44px;/u.test(styles),
    'メディア能力checkboxのlabelにも44 CSS px以上の横方向操作領域を確保してください');
  const report = await readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8');
  assert.ok(/disclosureTargets/u.test(report), 'レポートへ要約済みの標的寸法を保存してください');
  assert.ok(/buttonTargets/u.test(report), 'レポートへ可視button寸法を保存してください');
  assert.ok(/formControlTargets/u.test(report), 'レポートへ可視フォーム操作寸法を保存してください');
});

test('会話取込radioの選択肢全体を44 CSS px以上の共有操作標的にする', async () => {
  const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  const rule = styles.match(/#conversation-import-choice-options label\s*\{([^}]+)\}/u)?.[1] ?? '';
  assert.match(rule, /align-items:\s*center/u);
  assert.match(rule, /min-height:\s*2\.75rem/u,
    'radio本体を小さく保ったまま選択肢label全体へ44 CSS pxの操作領域を与えてください');
});

test('ダイアログ内のcheckboxとradio選択肢も44 CSS px以上にする', async () => {
  const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  const rule = styles.match(/dialog label:has\(> input\[type="checkbox"\]\),\s*dialog label:has\(> input\[type="radio"\]\)\s*\{([^}]+)\}/u)?.[1] ?? '';
  assert.match(rule, /min-height:\s*2\.75rem/u, '選択肢全体の操作標的高さを確保してください');
});

test('Disclosureのmarkerは共有SVGで描画し、hover・押下・open状態を共通化する', async () => {
  const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(styles, /summary\s*\{[^}]*list-style:\s*none/u,
    'Chromium標準markerを隠し共有markerの領域を確保してください');
  assert.match(styles, /summary::-webkit-details-marker\s*\{[^}]*display:\s*none/u,
    'WebKit markerも非表示にしてください');
  assert.match(styles, /summary::before\s*\{[^}]*mask-image:\s*url\("\.\.\/\.\.\/assets\/ui-icons\/chevron-right\.svg"\)/u,
    'chevron-right.svgを共有の開閉iconに使ってください');
  assert.match(styles, /summary::before\s*\{[^}]*background-color:\s*var\(--icon/u,
    'markerの色をテーマの意味色から取得してください');
  assert.match(styles, /details\[open\]\s*>\s*summary::before\s*\{[^}]*transform:\s*rotate\(90deg\)/u,
    'Disclosure状態を開いた向きで表してください');
  assert.match(styles, /summary:hover\s*\{[^}]*background:\s*var\(--icon-hover/u,
    'ポインターhoverを共有の完成色で表してください');
  assert.match(styles, /summary\s*\{[^}]*transition:\s*background-color\s+200ms\s+ease,\s*color\s+200ms\s+ease/u,
    '設定navigation hoverは最低200msの完成色fadeで安定して見せてください');
  assert.match(styles, /summary:active\s*\{[^}]*background:\s*var\(--panel/u,
    '押下状態を共有の完成色で表してください');
  assert.match(styles, /@media\s*\(prefers-reduced-motion:\s*reduce\)/u,
    'OSの動きを減らす設定ではmarker遷移を抑制してください');
  assert.match(styles, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?summary\s*\{\s*transition-duration:\s*0s/u,
    '動きを減らす設定ではsummary hover遷移も即時にしてください');
  assert.match(styles, /\.project-archived-sessions\s*>\s*summary\s*\{[^}]*color:\s*var\(--secondary-text/u,
    'アーカイブDisclosure見出しはライト／ダークの意味色tokenを使ってください');
});
