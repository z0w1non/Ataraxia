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
  const section = html.match(/<section aria-labelledby="projects-title">[\s\S]*?<\/section>/u)?.[0] ?? '';
  assert.ok(section.indexOf('id="project-list"') >= 0);
  assert.ok(section.indexOf('id="recent-sessions-details"') > section.indexOf('id="project-list"'),
    '最近のセッションはプロジェクト一覧の下に置いてください');
});

test('会話項目の文脈・翻訳・分岐操作をアクセシブルなアイコンbuttonにする', () => {
  const visibility = entryRenderer.slice(entryRenderer.indexOf('const visibility = createUiControlElement'), entryRenderer.indexOf('item.append(visibility)', entryRenderer.indexOf('const visibility = createUiControlElement')));
  const translation = entryRenderer.slice(entryRenderer.indexOf('const translateButton = createUiControlElement'), entryRenderer.indexOf('item.append(translateButton)', entryRenderer.indexOf('const translateButton = createUiControlElement')));
  const branch = entryRenderer.slice(entryRenderer.indexOf('const branch = createUiControlElement'), entryRenderer.indexOf('item.append(branch)', entryRenderer.indexOf('const branch = createUiControlElement')));
  for (const [name, source] of [['文脈切替', visibility], ['翻訳', translation], ['分岐', branch]]) {
    assert.ok(source, `${name}操作を維持してください`);
    assert.match(source, /classList\.add\('icon-button'\)/u, `${name}操作をicon-buttonにしてください`);
    assert.match(source, /dataset\.icon\s*=/u, `${name}操作へ既存SVG iconを割り当ててください`);
    assert.match(source, /setAttribute\('aria-label'/u, `${name}操作のアクセシブルな名前を保ってください`);
    assert.match(source, /textContent\s*=\s*''/u, `${name}操作の可視文字ラベルを外してください`);
  }
  assert.match(visibility, /setAttribute\('aria-pressed'/u, '文脈への包含状態を公開してください');
  assert.match(translation, /dataset\.icon\s*=\s*'dialog-text'/u, '翻訳操作には意味の合うテキスト系SVGを使ってください');
  assert.match(translation, /dataset\.tooltip/u, '翻訳操作の補足をツールチップで示してください');
  assert.match(branch, /dataset\.tooltip/u, '分岐操作の補足をツールチップで示してください');
});

test('会話を書き出すサブメニューtriggerは共通button classと他のmenu項目と同じ色を使う', () => {
  const start = renderer.indexOf('const createSessionSubmenu =');
  const end = renderer.indexOf('const { trigger: exportMenuTrigger', start);
  const factory = renderer.slice(start, end);
  assert.match(factory, /trigger\.classList\.add\('session-submenu-trigger'\)/u);
  assert.doesNotMatch(factory, /trigger\.className\s*=/u, '共通ui-button classを上書きしないでください');
  assert.ok(css.includes('.project-context-menu[popover] > button,'));
  assert.match(css, /\.project-context-menu\[popover\] > button,[\s\S]{0,300}color:\s*var\(--primary-text/u,
    'コンテキストメニューのbuttonは同じ既定前景色を使ってください');
  assert.match(css, /\.session-submenu-trigger\[aria-expanded="true"\]:hover\s*\{[^}]*background:\s*var\(--icon-hover/u,
    '展開中も同列menu項目と同じhover面色を維持してください');
});

test('送信済み依頼は右、回答は左へ配置し、両方の可視見出しを省く', () => {
  assert.match(css, /#conversation-entries\s*>\s*li\[data-entry-kind="assistant_report"\]\s*\{[^}]*justify-self:\s*start;[^}]*width:\s*100%/su,
    'Reporter以外のrole結果を含むエージェント回答panelも左端に揃えてください');
  assert.match(css, /#conversation-entries\s*>\s*li\[data-entry-kind="user_query"\][^{]*\{[^}]*justify-self:\s*end;[^}]*margin-inline-start:\s*auto/su);
  assert.match(css, /#conversation-entries\s*>\s*li\[data-entry-kind="assistant_report"\][^{]*\{[^}]*justify-self:\s*start;[^}]*margin-inline-end:\s*auto/su);
  assert.match(css, /#conversation-entries\s*>\s*li\[data-entry-kind="assistant_report"\][^{]*\{[^}]*align-items:\s*flex-start/su);
});

test('依頼入力欄は短い案内文を使い、可視labelは表示しない', () => {
  assert.match(html, /id="conversation-request"[^>]*placeholder="入力してください"/u);
  assert.doesNotMatch(html, /<label[^>]*for="conversation-request"/u);
});
