import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
const projectUi = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');

test('キーボード一覧を補助開示へまとめ、初期画面のProject/Session導線を優先する', () => {
  assert.match(html, /<details id="keyboard-shortcuts-details">\s*<summary>キーボードショートカット<\/summary>\s*<p id="keyboard-shortcuts-help">/u);
  assert.match(styles, /#project-sidebar\s*\{[^}]*max-height:\s*min\(40vh,\s*28rem\);[^}]*overflow-y:\s*auto;/su);
});

test('最小対応WindowでもProject/Sessionと会話を並列表示できる幅でsplit layoutへ切り替える', () => {
  assert.match(styles, /@media\s*\(min-width:\s*55rem\)[\s\S]{0,180}#app-workspace\s*\{[^}]*grid-template-columns:\s*minmax\(18rem,\s*23rem\)\s+minmax\(0,\s*1fr\)/u);
  assert.doesNotMatch(styles, /@media\s*\(min-width:\s*70rem\)/u);
});

test('Session検索と設定検索は同じ先頭SVG icon付きGrid入力テンプレートを使う', () => {
  const usesSharedTemplate = (id) => {
    const inputIndex = html.indexOf(`id="${id}"`);
    const wrapperStart = html.lastIndexOf('<div class="search-input', inputIndex);
    const wrapperEnd = html.indexOf('</div>', inputIndex);
    if (inputIndex < 0 || wrapperStart < 0 || wrapperEnd < inputIndex) return false;
    const wrapper = html.slice(wrapperStart, wrapperEnd);
    return wrapper.includes('<span class="search-input-icon" aria-hidden="true"></span>')
      && new RegExp(`<input\\b(?=[^>]*\\bid="${id}")[^>]*type="search"`, 'u').test(wrapper);
  };
  assert.deepEqual(['project-session-search', 'settings-search'].map(usesSharedTemplate), [true, true],
    '両検索を同じ共有アイコン・入力欄構造にしてください');
  const wrapperRule = styles.match(/\.search-input\s*\{([^}]+)\}/u)?.[1] ?? '';
  assert.match(wrapperRule, /display:\s*grid/u);
  assert.match(wrapperRule, /grid-template-columns:\s*1\.25rem\s+minmax\(0,\s*1fr\)/u);
  assert.match(wrapperRule, /min-height:\s*2\.875rem/u);
  assert.match(styles, /\.search-input:focus-within\s*\{[^}]*outline:\s*3px solid var\(--accent/u);
  assert.match(styles, /\.search-input-icon\s*\{[^}]*mask-image:\s*url\([^)]*assets\/ui-icons\/search\.svg["']?\)/su);
  assert.match(styles, /\.search-input\s+input\[type="search"\]\s*\{[^}]*min-width:\s*0;[^}]*height:\s*100%;[^}]*width:\s*100%/su);
  assert.doesNotMatch(styles, /\.search-input[^}]*position:\s*absolute|\.search-input[^}]*padding-left:\s*(?:[2-9]\d|\d{3,})px/su);
});

test('導入案内はProject/Sessionの状態に追従し、選択済み画面で古い指示を残さない', () => {
  const selection = projectUi.match(/async function selectSession\(projectName, session\) \{[\s\S]*?\n\}/u)?.[0] ?? '';
  assert.match(html, /<p id="app-description">プロジェクトを選択または作成します。<\/p>/u);
  assert.match(projectUi, /function updateProjectGuidance\([\s\S]{0,400}selectedSession[\s\S]{0,180}appDescription\.hidden\s*=\s*true/u);
  assert.match(projectUi, /updateProjectGuidance\(names\.length\)/u);
  assert.ok(selection.indexOf('selectedSession = { projectName, id: session.id, title: session.title }')
    < selection.indexOf('updateProjectGuidance()'), 'Project/Session選択の確定後に導入案内を更新してください');
  assert.match(selection, /selectedSession = \{\s*projectName,\s*id: session\.id,\s*title: session\.title\s*\};\s*showCommandApprovalLoading\(\);\s*const sessionIsRunning = isSessionWorkflowActive\(projectName, session\.id\);\s*conversationForm\.setAttribute\('aria-busy', String\(sessionIsRunning\)\);\s*workflowStatus\.textContent = sessionIsRunning\s*\? translate\('Workflowを実行しています。依頼欄から順番待ちへ追加できます。'\) : '';\s*conversationRequest\.value = sessionDraftStore\.get\(projectName, session\.id\);\s*conversationRequest\.dispatchEvent\(new Event\('input',\s*\{\s*bubbles:\s*true\s*\}\)\);\s*updateProjectGuidance\(\)/u,
    '案内更新前にbusy状態とSession専用下書きを復元してください');
});

test('送信buttonを依頼入力欄と同じComposer領域に置き、補助UIが押し下げない', () => {
  assert.match(html, /<form id="conversation-form" novalidate>[\s\S]*?<div id="conversation-composer-row">\s*<textarea id="conversation-request"[\s\S]*?<button id="conversation-submit" type="submit" disabled>実行<\/button>\s*<\/div>\s*<label id="prompt-inspection-option">[\s\S]*?<button id="prompt-inspection-open"[^>]*>今回の検査内容を表示<\/button>\s*<section id="request-queue-panel"[\s\S]*?<\/section>\s*<button id="continue-reporter" type="submit" formnovalidate disabled>回答の続きを生成<\/button>\s*<fieldset id="workspace-reference-tools"/u);
  assert.match(projectUi, /canContinueReporter\(session\.projectName, session\.id\)/u);
  assert.match(projectUi, /continueReporter \? translate\('回答の続きを作成してください。'\)/u);
  assert.match(projectUi, /event\.submitter === continueReporterButton/u);
  assert.match(styles, /#conversation-composer-row\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto;/su);
});

test('動きを減らす設定時は新しい回答への自動追従も瞬間移動へ切り替える', () => {
  assert.match(projectUi, /guiDisplaySettings\.autoScroll\)\s*conversationList\.lastElementChild\?\.scrollIntoView\(\{\s*block:\s*'end',\s*behavior:\s*guiDisplaySettings\.reduceMotion\s*\?\s*'instant'\s*:\s*'smooth'/u);
  assert.match(styles, /html\[data-reduce-motion="true"\]\s+\*,\s*html\[data-reduce-motion="true"\]\s+\*::before,\s*html\[data-reduce-motion="true"\]\s+\*::after\s*\{[^}]*scroll-behavior:\s*auto\s*!important/su);
  assert.match(styles, /transition-duration:\s*0s\s*!important/u,
    '動きを減らす設定では1フレーム未満の遷移も作らず、状態色を瞬時に反映してください');
});
