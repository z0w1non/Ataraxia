import { projectConversationActions } from '../../src/electron/conversation-action-model.js';
import { ConversationActions } from '../../src/electron/react-conversation-actions.js';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const entryRenderer = await readFile(new URL('../../src/electron/conversation-entry-renderer.js', import.meta.url), 'utf8');
const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');

test('会話の常用操作はアイコンに名前とツールチップを持たせる', () => {
  for (const id of ['session-branch-map-open', 'prompt-inspection-open',
    'web-search-open', 'personal-memory-insert', 'media-caption-run', 'media-transcription-run',
    'media-microphone-start', 'media-microphone-stop', 'media-microphone-transcribe', 'media-tool-insert', 'media-tool-discard']) {
    const button = html.match(new RegExp(`<button\\b[^>]*\\bid="${id}"[^>]*>[\\s\\S]*?<\\/button>`, 'u'))?.[0];
    assert.ok(button, id);
    assert.match(button, /class="icon-button ui-button"/u, id);
    assert.match(button, /data-icon="[^"]+"/u, id);
    assert.match(button, /aria-label="[^"]+"/u, id);
    assert.match(button, /data-tooltip="[^"]+"/u, id);
    assert.match(button, /><\/button>/u, id);
  }
});

test('最近のセッション一覧をプロジェクト一覧の後に置く', () => {
  const section = html.match(/<nav id="project-panel"[^>]*>[\s\S]*?<\/nav>/u)?.[0] ?? '';
  assert.doesNotMatch(section, /<section\b/u, 'プロジェクト領域を追加しない');
  assert.ok(section.indexOf('id="project-list"') >= 0);
  assert.ok(section.indexOf('id="recent-sessions-details"') > section.indexOf('id="project-list"'),
    '最近のセッションはプロジェクト一覧の下に置いてください');
});

test('会話項目の文脈・翻訳・分岐操作をアクセシブルなアイコンbuttonにする', () => {
  const actions = projectConversationActions({ entry: { kind: 'user_query', body: '依頼' }, index: 0,
    entries: [], translate: String });
  const html = renderToStaticMarkup(createElement(ConversationActions, { actions, translate: String }));
  for (const icon of ['eye', 'dialog-text', 'branch']) {
    const button = html.match(new RegExp('<button[^>]*data-icon="' + icon + '"[^>]*>', 'u'))?.[0] ?? '';
    assert.match(button, /class="ui-button icon-button"/u);
    assert.match(button, /aria-label="[^"]+"/u);
    assert.match(button, /data-tooltip="[^"]+"/u);
  }
  assert.match(html, /aria-pressed="true"/u);
});
test('会話を書き出すサブメニューtriggerは共通button classと他のmenu項目と同じ色を使う', async () => {
  const menu = await readFile(new URL('../../src/electron/react-session-menu.js', import.meta.url), 'utf8');
  assert.match(menu, /element\(UiButton, \{ ref: button, className: 'ui-button session-submenu-trigger'/u);
  assert.ok(css.includes('.project-context-menu[popover] > button,'));
  assert.match(css, /\.project-context-menu\[popover\] > button,[\s\S]{0,300}color:\s*var\(--primary-text/u);
  assert.match(css, /\.session-submenu-trigger\[aria-expanded="true"\]:hover\s*\{[^}]*background:\s*var\(--icon-hover/u);
});

test('送信済み依頼は右、回答は左へ配置し、両方の可視見出しを省く', () => {
  assert.match(css, /#conversation-entries\s*>\s*li:is\(\[data-entry-kind="assistant_report"\], \[data-stream-preview\]\)\s*\{[^}]*justify-self:\s*start;[^}]*width:\s*100%/su,
    'Reporter以外のrole結果を含むエージェント回答panelも左端に揃えてください');
  assert.match(css, /#conversation-entries\s*>\s*li\[data-entry-kind="user_query"\][^{]*\{[^}]*justify-self:\s*end;[^}]*margin-inline-start:\s*auto/su);
  assert.match(css, /#conversation-entries\s*>\s*li:is\(\[data-entry-kind="assistant_report"\], \[data-stream-preview\]\)[^{]*\{[^}]*justify-self:\s*start;[^}]*margin-inline-end:\s*auto/su);
  assert.match(css, /#conversation-entries\s*>\s*li:is\(\[data-entry-kind="assistant_report"\], \[data-stream-preview\]\)[^{]*\{[^}]*align-items:\s*flex-start/su);
});

test('依頼入力欄は短い案内文を使い、可視labelは表示しない', () => {
  assert.match(html, /id="conversation-request"[^>]*placeholder="入力してください"/u);
  assert.doesNotMatch(html, /<label[^>]*for="conversation-request"/u);
});
