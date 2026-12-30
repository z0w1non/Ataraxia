import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (name) => readFile(new URL('../../' + name, import.meta.url), 'utf8');

test('設定の親領域と操作群は共有間隔を使い、入力群は間隔を分ける', async () => {
  const css = await read('src/electron/styles.css');
  assert.match(css, /#settings-content > section,[\s\S]*?fieldset\.settings-group\)\s*\{[^}]*display: grid;[^}]*gap: var\(--group-gap\)/u);
  assert.match(css, /#settings-content :is\(\.ui-action-group, \.ui-actions\)\s*\{[^}]*flex-wrap: wrap;[^}]*gap: var\(--group-gap\)/u);
  assert.match(css, /:has\(> \.ui-field\)\s*\{[^}]*display: grid/u);
  assert.match(await read('src/electron/index.html'), /id="command-policy-rules" class="ui-stack"/u);
});

test('テキストモデル取得の入力は共有の余白を持つ親と項目にまとめる', async () => {
  const html = await read('src/electron/index.html');
  const group = html.match(/<legend data-i18n="gui_text_model_acquisition">[\s\S]*?<\/fieldset>/u)?.[0] ?? '';
  assert.match(group, /<div class="ui-stack">/u);
  for (const id of ['purpose', 'context', 'gpu', 'distribution', 'family', 'capacity', 'catalog', 'repository', 'file']) {
    const field = group.match(new RegExp('<div class="ui-field">\\s*<label[^>]*for="text-model-' + id + '"[\\s\\S]*?<\\/div>', 'u'))?.[0];
    assert.ok(field, id);
    assert.match(field, new RegExp('id="text-model-' + id + '"', 'u'));
  }
  const css = await read('src/electron/styles.css');
  assert.match(css, /\.ui-stack[^{}]*\{[^}]*gap:\s*var\(--group-gap\)/u);
});

test('設定の選択肢は実装値を使い、ラベルと入力を共有領域にまとめる', async () => {
  const html = await read('src/electron/index.html');
  for (const [id, value] of [['config-api-type', 'koboldcpp'], ['config-user-output-language', 'Japanese']]) {
    const field = html.match(new RegExp('<div class="ui-field"[^>]*>\\s*<label for="' + id + '"[\\s\\S]*?<\\/div>', 'u'))?.[0];
    assert.ok(field, id);
    assert.match(field, new RegExp('<select[^>]*id="' + id + '"[\\s\\S]*?value="' + value + '"', 'u'));
  }
  assert.match(html, /id="config-user-output-language"[\s\S]*?value="English"/u);
  const css = await read('src/electron/styles.css');
  assert.match(css, /\.ui-field\s*\{[^}]*display:\s*grid;[^}]*gap:/su);
  assert.match(css, /#expanded-composer-dialog > \.ui-field\s*\{[^}]*min-height:\s*0/u);
  assert.ok(css.includes('.ui-field:has(> [hidden]):not(:has(> :not([hidden]))) { display: none; }'));
  const principles = await read('docs/DESIGN_PRINCIPLES.md');
  assert.match(principles, /POL-018[\s\S]*?外側余白は原則0/u);
});

test('KoboldCppの起動操作と状態を同じ領域に配置し背景とビルド操作にアイコンを付ける', async () => {
  const html = await read('src/electron/index.html');
  const group = html.match(/<div class="local-backend-process-controls"[^>]*aria-label="KoboldCpp[^"]*"[\s\S]*?<\/div>/u)?.[0] ?? '';
  for (const id of ['koboldcpp-toggle', 'koboldcpp-process-status']) assert.ok(group.includes('id="' + id + '"'), id);
  assert.doesNotMatch(group, /id="koboldcpp-(start|stop)"/u);
  for (const id of ['koboldcpp-install', 'koboldcpp-toggle', 'koboldcpp-open-logs']) {
    const tag = html.match(new RegExp('<button[^>]*id="' + id + '"[^>]*>', 'u'))?.[0] ?? '';
    assert.match(tag, /data-icon="[^"]+"/u);
    assert.match(tag, /aria-label="[^"]+"/u);
  }
  assert.match(html, /<button[^>]*id="koboldcpp-build-detect"[^>]*>候補を調べる<\/button>/u);
  assert.match(html, /id="gui-background-import"[^>]*class="ui-button"/u);
  assert.match(html, /id="settings-page-background"[\s\S]*?id="gui-background-images"/u);
  assert.match(html, /id="gui-background-add-folder"[^>]*data-icon="folder-add"/u);
  assert.match(await read('assets/ui-icons/landscape.svg'), /<svg/u);
});

test('設定全体のラベルと単一入力は折り返し可能な共有配置を使う', async () => {
  const css = await read('src/electron/styles.css');
  assert.ok(css.includes(':not(.model-parameter-field):has(> label + :is(select'));
  assert.match(css, /flex-wrap: wrap;[\s\S]*?gap: var\(--field-gap\) var\(--group-gap\)/u);
  assert.match(css, /flex: 1 1 12rem;[\s\S]*?min-width: min\(12rem, 100%\)/u);
  const html = await read('src/electron/index.html');
  for (const id of ['koboldcpp-model-file-list', 'koboldcpp-transcription-model-list', 'koboldcpp-embedding-model-list']) {
    assert.match(html, new RegExp('<label[^>]*for="' + id + '"[\\s\\S]*?<select[^>]*id="' + id + '"', 'u'));
  }
  assert.match(await read('docs/REQUIREMENTS.md'), /REQ-043[^\n]*プルダウン[^\n]*横並び/u);
});
