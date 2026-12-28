import { readConfigurationSection } from '../configuration-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');

test('後段の共通入力規則も表示密度の高さと余白を維持する', () => {
  const common = /input\.ui-input,\s*select\.ui-select,\s*button\.ui-button,\s*textarea\.ui-textarea\s*\{([^}]*)\}/u.exec(styles)?.[1];
  const select = /select\.ui-select\s*\{([^}]*)\}/gu;
  const rules = [...styles.matchAll(select)].map(match => match[1]);
  assert.match(common, /min-height:\s*var\(--control-height\)/u);
  for (const rule of rules) {
    if (/min-height:/u.test(rule)) assert.match(rule, /min-height:\s*var\(--control-height\)/u);
    if (/padding-inline:/u.test(rule)) assert.match(rule, /padding-inline:\s*var\(--control-input-padding-inline\)/u);
  }
});

test('グループとダイアログは共有の見出しと角丸を使う', () => {
  assert.match(styles, /fieldset\.ui-group > legend\s*\{[^}]*font-weight: 400/u);
  assert.match(styles, /details\.ui-disclosure\s*\{[^}]*border-radius: var\(--panel-radius\)/u);
  assert.match(styles, /summary\.ui-disclosure-trigger\s*\{[^}]*border-radius: var\(--control-radius\)/u);
  assert.match(styles, /\.ui-dialog-header > \[data-icon="dialog-close"\]\s*\{[^}]*margin-inline-start: auto/u);
  assert.match(styles, /\.project-row:is\(:hover, :focus-within\) :is\(\.project-quick-create-session, \.project-actions-trigger\)/u);
  assert.doesNotMatch(styles, /#koboldcpp-build-selection legend\s*\{/u);
});
const controlClass = Object.freeze({ button: 'ui-button', input: 'ui-input', select: 'ui-select', textarea: 'ui-textarea',
  dialog: 'ui-dialog', fieldset: 'ui-group', details: 'ui-disclosure', summary: 'ui-disclosure-trigger', option: 'ui-option' });

function controlSelector(selector) {
  return selector.replace(/(?<![\w.-])\b(button|input|select|textarea|dialog|fieldset|details|summary|option)\b(?!\.ui-(?:button|input|select|textarea|dialog|group|disclosure|disclosure-trigger|option))/gu,
    (tagName) => `${tagName}.${controlClass[tagName]}`);
}

function declarations(selector) {
  selector = controlSelector(selector);
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const match = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, 'u').exec(styles);
  return match?.[1] ?? '';
}

function declarationsContaining(selectorFragment) {
  selectorFragment = controlSelector(selectorFragment);
  const selectorIndex = styles.indexOf(selectorFragment);
  if (selectorIndex < 0) return '';
  const openingBrace = styles.indexOf('{', selectorIndex);
  const closingBrace = styles.indexOf('}', openingBrace);
  return openingBrace < 0 || closingBrace < 0 ? '' : styles.slice(openingBrace + 1, closingBrace);
}

function blockBody(source, startMarker) {
  const start = source.indexOf(startMarker);
  const opening = source.indexOf('{', start);
  if (start < 0 || opening < 0) return '';
  let depth = 1;
  for (let index = opening + 1; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    if (source[index] === '}') depth -= 1;
    if (depth === 0) return source.slice(opening + 1, index);
  }
  return '';
}

function colorLuminance(hex) {
  const channels = hex.slice(1).match(/.{2}/gu).map((channel) => Number.parseInt(channel, 16) / 255)
    .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(first, second) {
  const [light, dark] = [colorLuminance(first), colorLuminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

function declaredHex(declaration, property) {
  const value = new RegExp(`(?:^|\\n)\\s*${property}:\\s*(#[0-9a-f]{3}(?:[0-9a-f]{3})?)`, 'iu').exec(declaration)?.[1];
  return value?.length === 4 ? `#${[...value.slice(1)].map((channel) => channel + channel).join('')}` : value ?? null;
}

test('通常ボタンと送信は透過背景と本文色を使う', () => {
  const secondary = declarations('button');
  assert.match(secondary, /background:\s*transparent/u);
  assert.match(secondary, /color:\s*var\(--primary-text/u);
  const primary = declarations('button[type="submit"],\nbutton.primary-action');
  assert.match(primary, /background:\s*transparent/u);
  assert.match(primary, /color:\s*var\(--primary-text/u);
});

test('通常・主操作・破壊操作それぞれにhoverと押下の完成色を割り当てる', () => {
  assert.match(declarations('button:hover'), /background:\s*var\(--icon-hover/u);
  assert.match(declarations('button:active'), /background:\s*var\(--panel/u);
  assert.match(declarations('button[type="submit"]:hover,\nbutton.primary-action:hover'), /icon-hover/u);
  assert.match(declarations('button[type="submit"]:active,\nbutton.primary-action:active'), /var\(--panel/u);
  assert.match(declarations('#model-profile-delete-confirm,\n#model-profile-delete-confirm:hover,\nbutton.danger,\nbutton.danger:hover'), /background:\s*#8f3038/iu);
  assert.match(declarations('#model-profile-delete-confirm:active,\nbutton.danger:active'), /background:\s*#76262d/iu);
});

test('設定と回答の続きボタンは共通の無効ボタン配色を使う', async () => {
  const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
  for (const id of ['settings-view-toggle', 'continue-reporter']) {
    const button = new RegExp(`<button[^>]*id="${id}"[^>]*>`, 'u').exec(html)?.[0] ?? '';
    assert.match(button, /class="[^"]*icon-button-standard-tone/u, `${id}は共通トーンを使う`);
  }

  const disabled = declarationsContaining('button:disabled,');
  assert.match(disabled, /background:\s*transparent/u);
  assert.match(disabled, /color:\s*var\(--secondary-text/u);
  assert.doesNotMatch(styles, /button\.icon-button-standard-tone:disabled/u,
    '共通トーンが無効時の意味色を上書きしない');
});

test('会話のアイコンボタンは通常時に背景を透過し、操作時の色を維持する', () => {
  const normal = declarations('#conversation-panel button.icon-button:not(:hover):not(:active)');
  assert.match(normal, /background:\s*transparent\s*;/u);
  const enabled = declarations('#conversation-panel button.icon-button:not(:hover):not(:active):not(:disabled)');
  assert.match(enabled, /color:\s*var\(--primary-text/u);
  assert.match(declarations('button.icon-button:hover'), /background:\s*var\(--icon-hover/u);
  assert.match(declarations('button:active'), /background:\s*var\(--panel/u);
  assert.match(declarationsContaining('button:disabled,'), /background:\s*transparent/u);
});

test('select本体と選択肢は共有テーマの通常・hover・選択・無効状態を持つ', async () => {
  const selectHover = declarations('select:hover');
  assert.match(selectHover, /background:\s*var\(--icon-hover/u);
  assert.match(selectHover, /color:\s*var\(--primary-text/u);
  assert.match(declarations('select:active'), /background:\s*var\(--panel/u);

  const options = declarations('option');
  assert.match(options, /background:\s*var\(--drawer/u);
  assert.match(options, /color:\s*var\(--primary-text/u);
  assert.match(styles, /select\.ui-select:not\(\[size\]\),\s*select\.ui-select\[size="1"\]\s*\{[^}]*appearance:\s*base-select;/u,
    '単一値selectはChromiumの意味・keyboard操作を保つCSS customizable selectを有効にしてください');
  assert.match(styles, /select\.ui-select:not\(\[size\]\)::picker\(select\),\s*select\.ui-select\[size="1"\]::picker\(select\)\s*\{[^}]*appearance:\s*base-select;/u,
    '候補Popupもstyle可能なpickerにしてください');
  assert.match(styles, /select\.ui-select:not\(\[size\]\)::picker\(select\),\s*select\.ui-select\[size="1"\]::picker\(select\)\s*\{[^}]*background:\s*var\(--drawer/u,
    '候補Popupのsurfaceを共有themeに結び付けてください');
  assert.match(styles, /select\.ui-select:not\(\[size\]\)::picker-icon,\s*select\.ui-select\[size="1"\]::picker-icon\s*\{[^}]*mask-image:\s*url\("\.\.\/\.\.\/assets\/ui-icons\/chevron-down\.svg"\)/u,
    '矢印は共有SVG資産を使い、画面別の図形を描かないでください');
  assert.match(styles, /select\.ui-select:not\(\[size\]\) option\.ui-option,\s*select\.ui-select\[size="1"\] option\.ui-option\s*\{[^}]*min-height:\s*2\.75rem/u,
    'style可能な選択肢に操作しやすい縦方向余白を与えてください');
  assert.match(styles, /select\.ui-select:not\(\[size\]\)::picker-icon,\s*select\.ui-select\[size="1"\]::picker-icon\s*\{[^}]*transition:\s*transform\s+200ms/u,
    '開閉状態を矢印の遷移で示し、200msの規則へ合わせてください');
  assert.match(styles, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?select\.ui-select:not\(\[size\]\)::picker-icon[\s\S]*?transition-duration:\s*0s/u,
    'OSの動きを減らす設定を尊重してください');
  const forcedColors = blockBody(styles, '@media (forced-colors: active)');
  assert.match(forcedColors, /select\.ui-select:not\(\[size\]\),\s*select\.ui-select\[size="1"\],[\s\S]*?appearance:\s*auto/u,
    'Windows高コントラストではOSのselect/picker描画へ戻してください');
  assert.match(forcedColors, /option\.ui-option\s*\{\s*background:\s*Canvas;\s*color:\s*CanvasText;\s*\}/u);
  assert.match(forcedColors, /option\.ui-option:disabled\s*\{\s*color:\s*GrayText;\s*\}/u);
  assert.match(forcedColors, /option\.ui-option:hover,\s*option\.ui-option:checked\s*\{\s*background:\s*Highlight;\s*color:\s*HighlightText;\s*\}/u);
  const selectedOrHoveredOption = declarationsContaining('option:hover,');
  assert.match(styles, /option\.ui-option:hover,\s*option\.ui-option:checked\s*\{/u);
  assert.match(selectedOrHoveredOption, /background:\s*var\(--accent-icon-hover/u);
  assert.match(selectedOrHoveredOption, /color:\s*var\(--accent-text/u);
  const disabledOption = declarations('option:disabled');
  assert.match(disabledOption, /background:\s*var\(--panel/u);
  assert.match(disabledOption, /color:\s*var\(--secondary-text/u);

  const themeSource = (await readConfigurationSection('gui_themes')).replace(/^\uFEFF/u, '');
  const { themes } = JSON.parse(themeSource);
  for (const [name, theme] of Object.entries(themes)) {
    for (const [state, foreground, background] of [
      ['通常', theme.primary_text, theme.drawer],
      ['hover/選択', theme.accent_text, theme.accent_icon_hover],
      ['無効', theme.secondary_text, theme.panel],
    ]) {
      assert.ok(contrastRatio(foreground, background) >= 4.5,
        `${name} select option ${state}コントラストが不足しています: ${contrastRatio(foreground, background).toFixed(2)}:1`);
    }
  }
});

test('共有プルダウンは選択文字列と展開アイコンを同じ領域の垂直中央へ配置する', () => {
  const baseSelect = /@supports\s*\(appearance:\s*base-select\)[\s\S]*?select\.ui-select:not\(\[size\]\),\s*select\.ui-select\[size="1"\]\s*\{([^}]*)\}/u.exec(styles)?.[1] ?? '';
  assert.match(baseSelect, /display:\s*flex\s*;/u);
  assert.match(baseSelect, /align-items:\s*center\s*;/u);
  assert.match(baseSelect, /padding-block:\s*0\s*;/u);
  const selectedContent = /select\.ui-select:not\(\[size\]\)\s*>\s*selectedcontent\s*\{([^}]*)\}/u.exec(styles)?.[1] ?? '';
  assert.match(selectedContent, /align-items:\s*center\s*;/u);
  assert.match(selectedContent, /align-self:\s*center\s*;/u);
  const pickerIcon = /select\.ui-select:not\(\[size\]\)::picker-icon,\s*select\.ui-select\[size="1"\]::picker-icon\s*\{([^}]*)\}/u.exec(styles)?.[1] ?? '';
  assert.match(pickerIcon, /align-self:\s*center\s*;/u);
  assert.match(pickerIcon, /margin-block:\s*auto\s*;/u);
});

test('テキスト入力と検索欄はhover/focus、textareaはhover時だけテーマ境界を示す', async () => {
  const textFieldState = declarationsContaining('input.ui-input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not(:disabled):hover:not(:focus)');
  assert.match(textFieldState, /border-color:\s*var\(--accent/u);
  assert.match(declarationsContaining('.search-input:has(input.ui-input[type="search"]:hover:not(:focus))'),
    /border-color:\s*var\(--accent/u);
  assert.doesNotMatch(styles, /\.search-input:focus-within\s*\{[^}]*border-color:\s*var\(--accent/u,
    '検索欄の入力中に枠線色を強調しない');
  assert.match(declarationsContaining('textarea.ui-textarea:not(:disabled):hover:not(:focus)'), /border-color:\s*var\(--accent/u);
  assert.doesNotMatch(styles, /textarea:not\(:disabled\):focus/u,
    'textareaのfocusだけで境界色を変えない');

  const themeSource = (await readConfigurationSection('gui_themes')).replace(/^\uFEFF/u, '');
  const { themes } = JSON.parse(themeSource);
  for (const [name, theme] of Object.entries(themes)) {
    assert.ok(contrastRatio(theme.accent, theme.drawer) >= 3,
      `${name}入力欄のhover/focus境界が背景から3:1未満です`);
  }
});

test('破壊操作の通常・hover・押下の実色宣言は全て4.5対1以上を保つ', () => {
  const normal = declarations('#model-profile-delete-confirm,\n#model-profile-delete-confirm:hover,\nbutton.danger,\nbutton.danger:hover');
  const hover = declarations('button.danger:hover');
  const active = declarations('#model-profile-delete-confirm:active,\nbutton.danger:active');
  const foreground = declaredHex(normal, 'color');
  assert.ok(foreground, '破壊操作の文字色を明示してください');
  for (const [state, rule] of [['通常', normal], ['hover', hover], ['押下', active]]) {
    const background = declaredHex(rule, 'background');
    assert.ok(background, `${state}時の破壊操作背景色を明示してください`);
    assert.ok(contrastRatio(foreground, background) >= 4.5,
      `${state}時のコントラストが不足しています: ${contrastRatio(foreground, background).toFixed(2)}:1`);
  }
});

test('無効状態は全コントロールで可読性を保ち、hoverやactiveでも色を変えない', () => {
  const disabledBase = declarations(':disabled');
  assert.match(disabledBase, /opacity:\s*1/u);
  assert.match(disabledBase, /cursor:\s*not-allowed/u);
  const disabledFields = declarations('input:disabled,\nselect:disabled,\ntextarea:disabled');
  assert.match(disabledFields, /background:\s*var\(--panel/u);
  assert.match(disabledFields, /color:\s*var\(--secondary-text/u);
  assert.match(declarations('input[type="checkbox"]:disabled'), /background-color:\s*var\(--secondary-text/u);
  const disabledButtons = declarationsContaining('button.danger:disabled:hover');
  for (const selector of ['button.ui-button:disabled,', 'button.ui-button:disabled:hover', 'button.ui-button:disabled:active',
    'button.ui-button[type="submit"]:disabled,', 'button.ui-button[type="submit"]:disabled:hover', 'button.ui-button.primary-action:disabled,',
    'button.ui-button.primary-action:disabled:hover', 'button.ui-button.danger:disabled,', 'button.ui-button.danger:disabled:hover',
    '#model-profile-delete-confirm:disabled,', '#model-profile-delete-confirm:disabled:hover',
    '#json-repair-dialog button.ui-button:disabled,', '#json-repair-dialog button.ui-button:disabled:hover',
    '.project-sessions button.ui-button[aria-pressed="true"]:disabled,', '.project-sessions button.ui-button[aria-pressed="true"]:disabled:hover']) {
    assert.ok(styles.includes(selector), `disabled style does not cover ${selector}`);
  }
  assert.match(disabledButtons, /background:\s*transparent/u);
  assert.match(disabledButtons, /color:\s*var\(--secondary-text/u);
  assert.match(disabledButtons, /border-style:\s*dashed/u);
  assert.doesNotMatch(styles, /textarea:disabled,\s*button:disabled\s*\{[^}]*opacity:\s*0\.55/u);
});

test('Session選択行は共通の選択背景と前景色を使う', () => {
  const selected = declarations('.project-panel-list-row:has(> :is([data-session-select], [data-recent-session-select])[aria-pressed="true"])');
  assert.match(selected, /background:\s*color-mix\(in srgb, var\(--primary-text\) 12%, transparent\)/u);
  assert.match(selected, /color:\s*var\(--primary-text/u);
  assert.match(declarations('#project-panel .project-panel-list-row:has(> :is([data-session-select], [data-recent-session-select])[aria-pressed="true"]) small'), /color:\s*inherit/u);
});
test('最近Session一覧も選択行の共通スタイルを使用する', () => {
  const selected = declarations('.project-panel-list-row:has(> :is([data-session-select], [data-recent-session-select])[aria-pressed="true"])');
  assert.match(selected, /background:\s*color-mix\(in srgb, var\(--primary-text\) 12%, transparent\)/u);
  assert.match(selected, /color:\s*var\(--primary-text/u);
  assert.match(declarations('#project-panel .project-panel-list-row:has(> :is([data-session-select], [data-recent-session-select])[aria-pressed="true"]) small'), /color:\s*inherit/u);
});
test('選択中Session行のホバー色と無効ボタンの共有規則を使う', () => {
  assert.match(declarations('.project-panel-list-row:has(> :is([data-session-select], [data-recent-session-select])[aria-pressed="true"]):is(:hover, :focus-within)'), /background:\s*color-mix\(in srgb, var\(--primary-text\) 18%, transparent\)/u);
  assert.match(declarationsContaining('.project-sessions button[aria-pressed="true"]:disabled:hover'), /background:\s*transparent/u);
});
test('keyboard focus-visibleは共有accent色の3px輪郭と外側offsetで見分けられる', () => {
  const focus = declarations(':focus-visible');
  assert.match(focus, /outline:\s*3px\s+solid\s+var\(--accent/u);
  assert.match(focus, /outline-offset:\s*2px/u);
});

test('range入力は標準操作を保ち、共有テーマのtrack・thumbと各操作状態を描画する', () => {
  const control = declarations('input[type="range"]');
  assert.match(control, /appearance:\s*none/u);
  assert.match(control, /background:\s*transparent/u);
  assert.match(control, /min-height:\s*2\.75rem/u);
  assert.match(control, /cursor:\s*ew-resize/u);

  const track = declarations('input[type="range"]::-webkit-slider-runnable-track');
  assert.match(track, /background:\s*var\(--border/u);
  assert.match(track, /border:\s*0/u);
  assert.match(track, /border-radius:\s*999px/u);
  assert.match(track, /height:\s*0\.375rem/u);

  const thumb = declarations('input[type="range"]::-webkit-slider-thumb');
  assert.match(thumb, /appearance:\s*none/u);
  assert.match(thumb, /background:\s*var\(--accent/u);
  assert.match(thumb, /border:\s*0/u);
  assert.match(thumb, /border-radius:\s*50%/u);
  assert.match(thumb, /height:\s*1\.25rem/u);
  assert.match(thumb, /width:\s*1\.25rem/u);
  assert.match(thumb, /margin-top:\s*-0\.4375rem/u);

  assert.match(declarations('input[type="range"]:hover::-webkit-slider-thumb'), /background:\s*var\(--accent-icon-hover/u);
  assert.match(declarations('input[type="range"]:active::-webkit-slider-thumb'), /background:\s*var\(--accent-pressed/u);
  const disabledThumb = declarations('input[type="range"]:disabled::-webkit-slider-thumb');
  assert.match(disabledThumb, /background:\s*linear-gradient\(/u);
  assert.match(disabledThumb, /0\.65rem 2px/u);
  assert.match(disabledThumb, /border:\s*1px solid var\(--border/u);
  assert.match(declarations('input[type="range"]:disabled::-webkit-slider-runnable-track'), /background:\s*var\(--panel/u);
});

test('rangeの境界とthumbはlight/dark各テーマで3対1以上の識別コントラストを保つ', async () => {
  const source = (await readConfigurationSection('gui_themes')).replace(/^\uFEFF/u, '');
  const { themes } = JSON.parse(source);
  for (const [name, theme] of Object.entries(themes)) {
    assert.ok(contrastRatio(theme.border, theme.panel) >= 3,
      `${name}のrange track境界は背景から識別できること`);
    for (const [state, color] of [['通常', theme.accent], ['hover', theme.accent_icon_hover],
      ['押下', theme.accent_pressed], ['無効境界', theme.border]]) {
      const background = state === '無効境界' ? theme.panel : theme.surface;
      assert.ok(contrastRatio(color, background) >= 3,
        `${name}のrange thumb ${state}コントラストが不足しています: ${contrastRatio(color, background).toFixed(2)}:1`);
    }
  }
});

test('checkboxは共有SVG状態描画と高コントラスト時のネイティブ描画を使う', () => {
  const control = declarations('input[type="checkbox"]');
  assert.match(control, /appearance:\s*none/u);
  assert.match(control, /background-color:\s*var\(--icon/u);
  assert.match(control, /mask-image:\s*url\("\.\.\/\.\.\/assets\/ui-icons\/checkbox-unchecked\.svg"\)/u);
  assert.match(control, /height:\s*1\.25rem/u);
  assert.match(control, /min-height:\s*auto/u);
  assert.match(control, /width:\s*1\.25rem/u);
  assert.match(declarations('input[type="checkbox"]:checked'), /mask-image:\s*url\("\.\.\/\.\.\/assets\/ui-icons\/checkbox-checked\.svg"\)/u);
  assert.match(declarations('input[type="checkbox"]:checked'), /background-color:\s*var\(--accent/u);
  assert.match(declarations('input[type="checkbox"]:hover'), /background-color:\s*var\(--accent-icon-hover/u);
  assert.match(declarations('input[type="checkbox"]:active'), /background-color:\s*var\(--accent-pressed/u);
  assert.match(declarations('input[type="checkbox"]:disabled'), /background-color:\s*var\(--secondary-text/u);

  const forcedColors = blockBody(styles, '@media (forced-colors: active)');
  assert.match(forcedColors, /appearance:\s*auto/u,
    'Windows高コントラスト時はOSの意味付き描画へ戻してください');
  assert.match(forcedColors, /accent-color:\s*Highlight/u);
  assert.match(forcedColors, /input\.ui-input\[type="checkbox"\],\s*input\.ui-input\[type="checkbox"\]:checked[\s\S]*?input\.ui-input\[type="checkbox"\]:disabled/u,
    'checked・hover・押下・無効状態すべてを高コントラスト描画へ戻してください');
});

test('checkboxの各テーマ描画状態は隣接するsurface/panelから3対1以上で識別できる', async () => {
  const source = (await readConfigurationSection('gui_themes')).replace(/^\uFEFF/u, '');
  const { themes } = JSON.parse(source);
  for (const [name, theme] of Object.entries(themes)) {
    for (const [state, foreground, backgrounds] of [
      ['通常', theme.icon, [theme.surface, theme.panel]],
      ['選択', theme.accent, [theme.surface, theme.panel]],
      ['hover', theme.accent_icon_hover, [theme.surface, theme.panel]],
      ['押下', theme.accent_pressed, [theme.surface, theme.panel]],
      ['無効', theme.secondary_text, [theme.panel]],
    ]) {
      for (const background of backgrounds) {
        assert.ok(contrastRatio(foreground, background) >= 3,
          `${name} checkbox ${state}コントラストが不足しています: ${contrastRatio(foreground, background).toFixed(2)}:1`);
      }
    }
  }
});

test('radioは共有SVG状態描画を使いChromium既定の外観と余白に依存しない', () => {
  const control = declarations('input[type="radio"]');
  assert.match(control, /appearance:\s*none/u);
  assert.match(control, /mask-image:\s*url\("\.\.\/\.\.\/assets\/ui-icons\/radio-unchecked\.svg"\)/u);
  assert.match(control, /height:\s*1\.25rem/u);
  assert.match(control, /min-height:\s*auto/u);
  assert.match(control, /padding:\s*0/u);
  assert.match(control, /width:\s*1\.25rem/u);
  assert.match(declarations('input[type="radio"]:checked'), /mask-image:\s*url\("\.\.\/\.\.\/assets\/ui-icons\/radio-checked\.svg"\)/u);
  assert.match(declarations('input[type="radio"]:checked'), /background-color:\s*var\(--accent/u);
  assert.match(declarations('input[type="radio"]:hover'), /background-color:\s*var\(--accent-icon-hover/u);
  assert.match(declarations('input[type="radio"]:active'), /background-color:\s*var\(--accent-pressed/u);
  assert.match(declarations('input[type="radio"]:disabled'), /background-color:\s*var\(--secondary-text/u);
  assert.match(styles, /input\.ui-input\[type="radio"\],\s*input\.ui-input\[type="radio"\]:checked,\s*input\.ui-input\[type="radio"\]:hover,\s*input\.ui-input\[type="radio"\]:active,\s*input\.ui-input\[type="radio"\]:disabled\s*\{[^}]*accent-color:\s*Highlight;[^}]*appearance:\s*auto;/u);
});

test('radioの各テーマ描画状態は隣接するsurface/panelから3対1以上で識別できる', async () => {
  const source = (await readConfigurationSection('gui_themes')).replace(/^\uFEFF/u, '');
  const { themes } = JSON.parse(source);
  for (const [name, theme] of Object.entries(themes)) {
    for (const [state, foreground, backgrounds] of [
      ['通常', theme.icon, [theme.surface, theme.panel]],
      ['選択', theme.accent, [theme.surface, theme.panel]],
      ['hover', theme.accent_icon_hover, [theme.surface, theme.panel]],
      ['押下', theme.accent_pressed, [theme.surface, theme.panel]],
      ['無効', theme.secondary_text, [theme.panel]],
    ]) {
      for (const background of backgrounds) {
        assert.ok(contrastRatio(foreground, background) >= 3,
          `${name} radio ${state}コントラストが不足しています: ${contrastRatio(foreground, background).toFixed(2)}:1`);
      }
    }
  }
});
test('セッション操作メニューは行の表示切替規則を使う', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.session-row > \.session-actions-trigger\s*\{[^}]*opacity:\s*0;[^}]*pointer-events:\s*none;[^}]*transition:/u);
  assert.match(css, /\.session-row:is\(:hover, :focus-within, :has\(> \[aria-expanded="true"\]\)\) > \.session-actions-trigger/u);
});

test('コンテキストメニューのボタンは共通の枠なしスタイルを維持する', () => {
  const exclusions = styles.match(/:not\(:where\(\.workspace-command-list \*, \.project-context-menu \*, \.conversation-entry-context-menu \*\)\)/gu) ?? [];
  assert.equal(exclusions.length, 5);
  assert.match(styles, /:is\(\.project-context-menu, \.conversation-entry-context-menu\) button\.ui-button\s*\{[^}]*border: 0;[^}]*display: flex;/u);
});
