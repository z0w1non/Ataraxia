import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createLocaleTextTranslator, createLocalizedTemplateTag, localizeStaticDocument, formatUiTranslation, resolveUiLiteralTranslations } from '../../src/electron/ui-localization.js';
import { conversationExportTranslations } from '../../src/electron/gui-smoke-conversation-export.js';
import { conversationCheckTranslations } from '../../src/electron/gui-smoke-conversation-checks.js';
import { requiredSetupModelFile, requiredSetupLibraries } from '../../src/domain/required-setup-items.js';

test('セットアップの案内は両言語で現行の必須資産を示す', async () => {
  for (const language of ['ja', 'en']) {
    const locale = JSON.parse(await readFile(new URL('../../locales/' + language + '.json', import.meta.url), 'utf8'));
    const guidance = locale.setup_registration_note;
    for (const name of [requiredSetupModelFile, ...requiredSetupLibraries.map(library => library.name)]) {
      assert.ok(guidance.includes(name), language + ' / ' + name);
    }
    assert.doesNotMatch(guidance, /Phi-4-mini-instruct-Q4_K_M/u);
  }
});

test('GUI検査の表示文言は言語辞書を参照し欠落時は拒否する', () => {
  assert.deepEqual(resolveUiLiteralTranslations('ja', {}, ['保存']), { 保存: '保存' });
  assert.deepEqual(resolveUiLiteralTranslations('en', { 保存: 'Saved' }, ['保存']), { 保存: 'Saved' });
  assert.throws(() => resolveUiLiteralTranslations('en', {}, ['保存']));
  assert.throws(() => resolveUiLiteralTranslations('unknown', {}, ['保存']));
});

test('GUIスモークの参照キーはすべて登録され英語の書式引数を維持する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const dictionary = JSON.parse(await readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8'));
  const registry = source.match(/const guiSmokeLiteralMessages = [\s\S]*?resolveUiLiteralTranslations\([^\n]*\n([\s\S]*?)\]\) : null;/u);
  assert.ok(registry, 'GUIスモーク翻訳の登録一覧が見つからない');
  const keys = new Set([...registry[1].matchAll(/'([^'\n]+)'/gu)].map((match) => match[1].replace(/\\n/gu, '\n')));
  const references = [...source.matchAll(/guiSmokeLiteralMessages\[['"]([^'"]+)['"]\]/gu)].map((match) => match[1]);
  assert.ok(references.length > 0);
  const placeholders = (value) => [...value.matchAll(/\{\d+\}/gu)].map(([token]) => token).sort();
  for (const key of references) assert.ok(keys.has(key), '未登録のGUIスモーク翻訳: ' + key);
  for (const key of keys) {
    assert.ok(typeof dictionary[key] === 'string' && dictionary[key].trim(), '英語翻訳の欠落: ' + key);
    assert.deepEqual(placeholders(dictionary[key]), placeholders(key), '書式引数: ' + key);
  }
  const readLocale = async (name) => JSON.parse((await readFile(new URL('../../locales/' + name + '.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));
  const englishUi = await readLocale('en');
  const japaneseUi = await readLocale('ja');
  assert.equal(dictionary[japaneseUi.gui_project_default_saved], englishUi.gui_project_default_saved,
    'プロジェクト既定保存通知は画面キーと英語辞書で一致する');
});

test('画面の翻訳呼び出しは英語辞書で解決でき、書式引数を維持する', async () => {
  const read = (file) => readFile(new URL('../../' + file, import.meta.url), 'utf8');
  const parse = async (file) => JSON.parse((await read(file)).replace(/^\uFEFF/u, ''));
  const translate = createLocaleTextTranslator(await parse('locales/ja.json'), await parse('locales/en.json'),
    await parse('locales/electron-ui-static-en.json'));
  const directory = new URL('../../src/electron/', import.meta.url);
  const japanese = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
  const placeholders = (text) => [...text.matchAll(/\{\d+\}/gu)].map(([value]) => value).sort();
  let count = 0;
  for (const file of await readdir(directory)) {
    if (!file.endsWith('.js')) continue;
    const source = await read('src/electron/' + file);
    for (const [, literal] of source.matchAll(/\btranslate\('([^'\n]+)'\)/gu)) {
      if (!japanese.test(literal)) continue;
      count++;
      const rendered = translate(literal);
      assert.notEqual(rendered, literal, '未解決の翻訳: ' + file + ' / ' + literal);
      assert.deepEqual(placeholders(rendered), placeholders(literal), '書式引数: ' + file + ' / ' + literal);
    }
  }
  assert.ok(count > 0);
});

test('翻訳キーの書式引数を検証して表示する', () => {
  assert.equal(formatUiTranslation({ saved: '{1} / {0} / {1}' }, 'saved', 'A', 'B'), 'B / A / B');
  assert.throws(() => formatUiTranslation({}, 'saved'), /Missing UI translation/u);
  assert.throws(() => formatUiTranslation({ saved: '{1}' }, 'saved', 'A'), /Missing UI argument/u);
});

test('プロジェクトとセッションの操作通知は画面とGUI検査で翻訳キーを共有する', async () => {
  const read = (file) => readFile(new URL('../../' + file, import.meta.url), 'utf8');
  const dictionaries = await Promise.all(['ja', 'en'].map(async (language) =>
    JSON.parse((await read('locales/' + language + '.json')).replace(/^\uFEFF/u, ''))));
  const [ui, smoke] = await Promise.all([read('src/electron/project-ui.js'), read('src/electron/main.js')]);
  const keys = ['gui_project_rename_completed', 'gui_session_create_completed', 'gui_prompt_component_import_saved',
    'gui_prompt_import_cancelled', 'gui_msty_import_cancelled', 'gui_msty_import_saved',
    'gui_workspace_file_opened', 'gui_workspace_file_revealed'];
  for (const key of keys) {
    assert.ok(ui.includes(key) && smoke.includes(key), key);
    const placeholders = dictionaries.map((dictionary) => {
      assert.ok(formatUiTranslation(dictionary, key, 'A', 'B', 'C'));
      return [...dictionary[key].matchAll(/\{\d+\}/gu)].map(([value]) => value).sort();
    });
    assert.deepEqual(placeholders[0], placeholders[1], key);
  }
});

test('セッション承認保存の画面とGUI検査は同じ翻訳キーを使用する', async () => {
  const read = (file) => readFile(new URL('../../' + file, import.meta.url), 'utf8');
  const key = 'gui_session_command_approvals_saved';
  for (const language of ['ja', 'en']) {
    const dictionary = JSON.parse((await read(`locales/${language}.json`)).replace(/^\uFEFF/u, ''));
    assert.ok(formatUiTranslation(dictionary, key));
  }
  assert.match(await read('src/electron/project-ui.js'), /formatUiTranslation\(localeData\.targetLocale, 'gui_session_command_approvals_saved'\)/u);
  assert.match(await read('src/electron/main.js'), /targetLocale\.gui_session_command_approvals_saved/u);
});

test('復帰点の確認操作とGUI検査は翻訳キーと復元名を共有する', async () => {
  const read = (file) => readFile(new URL('../../' + file, import.meta.url), 'utf8');
  const keys = ['gui_restore_this_checkpoint', 'gui_delete_this_checkpoint', 'gui_checkpoint_restored'];
  for (const language of ['ja', 'en']) {
    const dictionary = JSON.parse((await read(`locales/${language}.json`)).replace(/^\uFEFF/u, ''));
    assert.ok(formatUiTranslation(dictionary, keys[0]));
    assert.ok(formatUiTranslation(dictionary, keys[1]));
    assert.ok(formatUiTranslation(dictionary, keys[2], 'Synthetic checkpoint').includes('Synthetic checkpoint'));
  }
  const [ui, smoke] = await Promise.all([read('src/electron/project-ui.js'), read('src/electron/gui-smoke-session-snapshot.js')]);
  for (const key of keys) { assert.ok(ui.includes(key)); assert.ok(smoke.includes(key)); }
});

test('モデル設定とプリセットのGUI検査は画面と同じ翻訳キーを使用する', async () => {
  const read = (file) => readFile(new URL('../../' + file, import.meta.url), 'utf8');
  const keys = ['gui_model_preset_applied', 'gui_model_settings_saved', 'gui_personal_preset_created',
    'gui_personal_preset_updated', 'gui_personal_preset_renamed', 'gui_personal_preset_deleted',
    'gui_connection_profile_added_you_can_enable_it_from_the_selection_list', 'gui_connection_profile_saved'];
  const [ui, presets, profiles] = await Promise.all([read('src/electron/project-ui.js'),
    read('src/electron/gui-smoke-model-presets.js'), read('src/electron/gui-smoke-model-profiles.js')]);
  for (const language of ['ja', 'en']) {
    const dictionary = JSON.parse((await read(`locales/${language}.json`)).replace(/^\uFEFF/u, ''));
    for (const key of keys) assert.ok(formatUiTranslation(dictionary, key));
  }
  for (const key of keys) { assert.ok(ui.includes(key)); assert.ok((presets + profiles).includes(key)); }
});

test('関連会話検索の件数通知は翻訳キーと件数を画面・GUI検査で共有する', async () => {
  const read = (file) => readFile(new URL('../../' + file, import.meta.url), 'utf8');
  const key = 'gui_related_conversation_results';
  for (const language of ['ja', 'en']) {
    const dictionary = JSON.parse((await read(`locales/${language}.json`)).replace(/^\uFEFF/u, ''));
    assert.ok(formatUiTranslation(dictionary, key, 2).includes('2'));
  }
  assert.ok((await read('src/electron/project-ui.js')).includes(key));
  assert.ok((await read('src/electron/gui-smoke-related-conversation.js')).includes(key));
});

test('会話の書き出し検査は両言語の実キーと書式引数を使用する', async () => {
  for (const language of ['ja', 'en']) {
    const source = await readFile(new URL(`../../locales/${language}.json`, import.meta.url), 'utf8');
    const locale = JSON.parse(source.replace(/^\uFEFF/u, ''));
    const [cancelled, copy, saved, labels] = conversationExportTranslations(locale);
    const checks = conversationCheckTranslations(locale);
    assert.equal(checks.gui_regenerate_latest_request, locale.gui_regenerate_latest_request);
    assert.deepEqual([...checks.gui_model_comparison_saved.matchAll(/\{\d+\}/gu)].map(([value]) => value), ['{0}', '{1}']);
    assert.throws(() => conversationCheckTranslations({ ...locale, gui_answer_snapshot_restored: '' }), /Missing UI translation/u);
    assert.equal(cancelled, locale.gui_file_save_cancelled);
    for (const template of [copy, saved]) assert.deepEqual([...template.matchAll(/\{\d+\}/gu)].map(([value]) => value), ['{0}', '{1}']);
    assert.equal(Object.keys(labels).length, 6);
    assert.ok(formatUiTranslation(locale, 'gui_conversation_export_file_status', 'Session', 'file.json').includes('file.json'));
    assert.throws(() => conversationExportTranslations({ ...locale, gui_export_format_csv: '' }), /Missing UI translation/u);
  }
});

test('静的HTMLの日本語UI文言と属性は英語表示で解決できる', async () => {
  const read = async (file) => (await readFile(new URL('../../' + file, import.meta.url), 'utf8')).replace(/^\uFEFF/u, '');
  const [html, ja, en, literals] = await Promise.all(['src/electron/index.html', 'locales/ja.json',
    'locales/en.json', 'locales/electron-ui-static-en.json'].map(read));
  const source = JSON.parse(ja), target = JSON.parse(en);
  const translate = createLocaleTextTranslator(source, target, JSON.parse(literals));
  const japanese = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
  const inspect = (markup) => {
    const issues = [];
    const content = markup.replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/giu, '');
    const check = (value) => {
      if (japanese.test(value) && translate(value) === value) issues.push(value);
    };
    for (const [, key] of content.matchAll(/\bdata-i18n="([^"]+)"/gu)) {
      if (!source[key] || !target[key]) issues.push('Missing key: ' + key);
    }
    for (const match of content.matchAll(/>([^<>]+)</gu)) {
      const precedingTag = content.slice(content.lastIndexOf('<', match.index), match.index + 1);
      if (!/\bdata-i18n="[^"]+"/u.test(precedingTag)) check(match[1].trim());
    }
    for (const match of content.matchAll(/\b(?:placeholder|title|data-tooltip|aria-label)="([^"]+)"/gu)) check(match[1]);
    return issues;
  };
  assert.deepEqual(inspect('<button aria-label="\u672a\u7ffb\u8a33\u306e\u64cd\u4f5c">x</button>'),
    ['\u672a\u7ffb\u8a33\u306e\u64cd\u4f5c'], '未翻訳属性の検出を確認する');
  assert.deepEqual(inspect('<p><b>x</b>\u672a\u7ffb\u8a33</p>'), ['\u672a\u7ffb\u8a33'],
    '入れ子の後の未翻訳文言も検出する');
  assert.deepEqual(inspect(html), []);
});

test('旧画面の中立ラベルとツールチップは現行の翻訳経路で両言語を解決できる', async () => {
  const read = async (file) => (await readFile(new URL(`../../${file}`, import.meta.url), 'utf8')).replace(/^\uFEFF/u, '');
  const [jaSource, enSource, literals] = await Promise.all([
    'locales/ja.json', 'locales/en.json',
    'locales/electron-ui-static-en.json',
  ].map(read));
  const ja = JSON.parse(jaSource);
  const en = JSON.parse(enSource);
  const translate = createLocaleTextTranslator(ja, en, JSON.parse(literals));
  const keys = [...new Set(JSON.parse(await read('tests-node/fixtures/legacy-gui-locale-keys.json')))];
  const placeholders = (text) => [...text.matchAll(/\{\d+\}/gu)].map(([value]) => value).sort();
  assert.ok(keys.length > 0);
  for (const key of keys) {
    assert.ok(typeof ja[key] === 'string' && ja[key].trim(), `日本語の文言がありません: ${key}`);
    assert.ok(typeof en[key] === 'string' && en[key].trim(), `英語の文言がありません: ${key}`);
    assert.deepEqual(placeholders(en[key]), placeholders(ja[key]), `書式引数: ${key}`);
    const rendered = translate(ja[key]);
    assert.equal(rendered, en[key], `英語表示がキーの文言と一致しません: ${key}`);
    assert.doesNotMatch(rendered, /[ぁ-んァ-ン一-龯]/u, `英語の表示経路で未解決: ${key}`);
    assert.deepEqual(placeholders(rendered), placeholders(ja[key]), `表示時の書式引数: ${key}`);
  }
});

test('テーマ選択の実HTMLは英語表示でも選択IDと三つのラベルを保持する', async () => {
  const read = (file) => readFile(new URL(`../../${file}`, import.meta.url), 'utf8');
  const parse = (source) => JSON.parse(source.replace(/^\uFEFF/u, ''));
  const [html, ja, en, literals] = await Promise.all(['src/electron/index.html', 'locales/ja.json',
    'locales/en.json', 'locales/electron-ui-static-en.json'].map(read));
  const select = html.match(/<select\b[^>]*id="gui-theme-select"[^>]*>([\s\S]*?)<\/select>/u)?.[1] ?? '';
  const options = [...select.matchAll(/<option\s+value="([^"]+)"[^>]*>([^<]+)<\/option>/gu)]
    .map(([, value, text]) => ({ value, data: text }));
  let index = 0;
  const document = { documentElement: {}, body: {}, querySelectorAll: () => [],
    createTreeWalker: () => ({ nextNode: () => options[index++] ?? null }) };
  localizeStaticDocument(document, 'en', parse(ja), parse(en), parse(literals));
  assert.equal(document.documentElement.lang, 'en');
  const english = parse(en);
  assert.deepEqual(options.map(({ value, data }) => [value, data]), [
    ['system', english.gui_theme_option_system], ['light', english.gui_theme_option_light], ['dark', english.gui_theme_option_dark],
  ]);
  const main = await read('src/electron/main.js');
  assert.match(main, /Theme options did not retain their values and English labels/u,
    '英語GUI smokeでも実際の選択肢を検査する');
});

test('日本語localeに一致するHTML文言だけを英語へ置き換え、前後空白を保持する', () => {
  const translate = createLocaleTextTranslator(
    { gui_ready: '準備完了', gui_project: 'プロジェクト' },
    { gui_ready: 'Ready', gui_project: 'Projects' },
  );
  assert.equal(translate('  準備完了\n'), '  Ready\n');
  assert.equal(translate('プロジェクト'), 'Projects');
  assert.equal(translate('ユーザー入力'), 'ユーザー入力');
});

test('曖昧または空の翻訳は元の文言を保つ', () => {
  const translate = createLocaleTextTranslator(
    { first: '設定', second: '設定', empty: '空欄' },
    { first: 'Settings', second: 'Configuration', empty: '' },
  );
  assert.equal(translate('設定'), '設定');
  assert.equal(translate('空欄'), '空欄');
});

test('書式付きUI文言だけ翻訳し、補間した利用者データはそのまま保持する', () => {
  const translate = createLocaleTextTranslator({}, {}, {
    'Session 「{0}」を作成しました。': 'Created session “{0}”.',
    'モデル比較を保存しました。候補 {0}件、失敗 {1}件。元の選択は維持されています。': 'Model comparison saved: {0} candidates, {1} failures. The original selection was preserved.',
    '選択中: {0}': 'Selected: {0}',
    '{0}{1}の出典ラベル付き個人メモリを依頼の下書きへ挿入しました。送信はしていません。': 'Inserted personal memory from {0}{1} into the request draft with its source label. Nothing was sent.',
  });
  const formatUi = createLocalizedTemplateTag(translate);
  const userValue = '日本語の利用者入力 {0}';
  assert.equal(formatUi`Session 「${userValue}」を作成しました。`, `Created session “${userValue}”.`);
  assert.equal(formatUi`未登録の文言 ${userValue}`, `未登録の文言 ${userValue}`);
  assert.equal(formatUi`モデル比較を保存しました。候補 ${2}件、失敗 ${1}件。元の選択は維持されています。`,
    'Model comparison saved: 2 candidates, 1 failures. The original selection was preserved.');
  assert.equal(formatUi`選択中: ${'model-日本語-42.gguf'}`, 'Selected: model-日本語-42.gguf');
  assert.equal(formatUi`${'memory-type'}${' / user-path'}の出典ラベル付き個人メモリを依頼の下書きへ挿入しました。送信はしていません。`,
    'Inserted personal memory from memory-type / user-path into the request draft with its source label. Nothing was sent.');
  assert.equal(formatUi`${'外部ページタイトル'} — ${'https://example.invalid'}\n\n${'未検証の本文'}`,
    '外部ページタイトル — https://example.invalid\n\n未検証の本文');
});

test('明示的なRenderer文言補完は辞書欠落と曖昧一致を解消する', () => {
  const translate = createLocaleTextTranslator(
    { first: '設定', second: '設定' }, { first: 'Settings', second: 'Configuration' },
    { 設定: 'Preferences', 'プロジェクトを選択または作成します。': 'Select or create a project.' },
  );
  assert.equal(translate('設定'), 'Preferences');
  assert.equal(translate('プロジェクトを選択または作成します。'), 'Select or create a project.');
});

test('すでに対象言語の文言と空文字列は変更しない', () => {
  const translate = createLocaleTextTranslator({ gui_ready: '準備完了' }, { gui_ready: 'Ready' });
  assert.equal(translate('Ready'), 'Ready');
  assert.equal(translate(''), '');
});

test('設定タブは同じ日本語を持つ別のキーに影響されず、選択言語の文言を表示する', async () => {
  const read = async (file) => (await readFile(new URL(`../../${file}`, import.meta.url), 'utf8')).replace(/^\uFEFF/u, '');
  const [html, jaSource, enSource] = await Promise.all(['src/electron/index.html', 'locales/ja.json', 'locales/en.json'].map(read));
  const ja = JSON.parse(jaSource), en = JSON.parse(enSource);
  const main = await read('src/electron/main.js');
  const smokeKeys = main.match(/const expectedSettingsTabLabels = resolveUiTranslationKeys\(englishUiMessages, \[([\s\S]*?)\]\);/u);
  assert.ok(smokeKeys, '設定タブの英語スモーク期待値が見つからない');
  const tabs = [...html.matchAll(/<button\b[^>]*id="settings-tab-([^"]+)"[^>]*>([^<]+)<\/button>/gu)]
    .map(([, id, text]) => ({ id, textContent: text, dataset: {}, getAttribute: () => null }));
  for (const tab of tabs) {
    const tag = html.match(new RegExp(`<button\\b[^>]*id="settings-tab-${tab.id}"[^>]*>`, 'u'))[0];
    tab.dataset.i18n = tag.match(/data-i18n="([^"]+)"/u)?.[1];
  }
  assert.deepEqual([...smokeKeys[1].matchAll(/'(gui_settings_tab_[a-z_]+)'/gu)].map((match) => match[1]),
    tabs.map((tab) => tab.dataset.i18n), '設定タブの英語スモーク期待値は画面の順序と一致する');
  const document = { documentElement: {}, body: {}, createTreeWalker: () => ({ nextNode: () => null }),
    querySelectorAll: (selector) => selector === '[data-i18n]' ? tabs : [] };
  localizeStaticDocument(document, 'en', ja, en);
  assert.deepEqual(tabs.map(({ id, textContent }) => [id, textContent]), [
    ['application', 'General'], ['features', 'Add features'], ['display', 'Display settings'], ['background', 'Background images'], ['roleplay', 'Roleplay'], ['structured-state', 'Structured state'], ['model-management', 'Model management'], ['model-connection', 'Language'], ['media-generation', 'Media generation'],
    ['generation', 'Generation settings'], ['mcp', 'MCP server integration'],
    ['command-policy', 'Global command permissions'], ['openapi', 'OpenAPI integration'], ['lan-web', 'Web access'], ['web-search', 'Web search settings'],
  ]);
  assert.ok(tabs.every(({ dataset }) => dataset.i18n && typeof ja[dataset.i18n] === 'string'));
});

test('静的Renderer文言とアクセシブルな名前を選択localeに合わせて更新する', () => {
  const attributes = new Map([['aria-label', '準備完了ボタン'], ['placeholder', '入力してください'], ['data-tooltip', '操作の説明']]);
  const element = { hasAttribute: (name) => attributes.has(name), getAttribute: (name) => attributes.get(name),
    setAttribute: (name, value) => attributes.set(name, value) };
  const nodes = [{ data: '準備完了' }, { data: ' 日本語のみ ' }];
  let index = 0;
  const document = { documentElement: { lang: 'ja' }, body: {}, title: 'Ataraxia',
    createTreeWalker: () => ({ nextNode: () => nodes[index++] ?? null }),
    querySelectorAll: (selector) => selector === '[data-i18n]' ? [] : [element] };
  const translate = localizeStaticDocument(document, 'en',
    { gui_ready: '準備完了', gui_button: '準備完了ボタン', gui_input: '入力してください', gui_help: '操作の説明' },
    { gui_ready: 'Ready', gui_button: 'Ready button', gui_input: 'Enter text', gui_help: 'Operation help' }, { '日本語のみ': 'Japanese only' });
  assert.equal(document.documentElement.lang, 'en');
  assert.deepEqual(nodes.map((node) => node.data), ['Ready', ' Japanese only ']);
  assert.deepEqual([...attributes], [['aria-label', 'Ready button'], ['placeholder', 'Enter text'], ['data-tooltip', 'Operation help']]);
  assert.equal(typeof translate.translate, 'function');
  assert.equal(translate.translate('準備完了'), 'Ready');
});

test('GUI翻訳キーの両言語と書式引数が一致する', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const dictionaries = await Promise.all(['ja', 'en'].map(async (language) =>
    JSON.parse((await readFile(path.join(repositoryRoot, 'locales', language + '.json'), 'utf8')).replace(/^\uFEFF/u, ''))));
  const [ja, en] = dictionaries;
  const keys = new Set(dictionaries.flatMap((locale) => Object.keys(locale).filter((key) => key.startsWith('gui_'))));
  const argumentsIn = (text) => [...text.matchAll(/\{\d+\}/gu)].map(([argument]) => argument).sort();
  for (const key of keys) {
    assert.equal(typeof ja[key], 'string', key);
    assert.equal(typeof en[key], 'string', key);
    assert.equal(Boolean(ja[key].trim()), Boolean(en[key].trim()), key);
    assert.deepEqual(argumentsIn(ja[key]), argumentsIn(en[key]), key);
  }
});

test('実際のja/en localeファイルから設定画面のラベルを解決する', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const loadLocale = async (name) => {
    let source = await readFile(path.join(repositoryRoot, 'locales', `${name}.json`), 'utf8');
    if (source.charCodeAt(0) === 0xfeff) source = source.slice(1);
    return JSON.parse(source);
  };
  const [ja, en, html] = await Promise.all([
    loadLocale('ja'), loadLocale('en'), readFile(path.join(repositoryRoot, 'src', 'electron', 'index.html'), 'utf8'),
  ]);
  const translate = createLocaleTextTranslator(ja, en);
  assert.equal(translate(ja.gui_conversation_font_scale), en.gui_conversation_font_scale);
  assert.equal(translate(ja.gui_search_sessions), en.gui_search_sessions);
  const searchElement = html.match(/<input\b(?=[^>]*id="project-session-search")[^>]*>/u)?.[0] ?? '';
  const searchTooltip = searchElement.match(/\bdata-tooltip=(?:"([^"]*)"|'([^']*)')/u);
  assert.ok(searchTooltip, 'セッション検索欄に共通Tooltipの文面を設定してください');
  const tooltipAttribute = (searchTooltip[1] ?? searchTooltip[2]).replaceAll('&lt;', '<').replaceAll('&gt;', '>');
  assert.equal(tooltipAttribute, ja.gui_search_syntax,
    'セッション検索Tooltipは日本語localeの正本から翻訳可能な文字列を使ってください');
  assert.equal(translate(tooltipAttribute), en.gui_search_syntax,
    '実際のセッション検索Tooltipを英語localeへ変換してください');
});

test('英語の静的UI補完辞書が日本語固定の主要HTML文言を解決する', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [source, jaSource, enSource] = await Promise.all([
    readFile(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'ja.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'en.json'), 'utf8'),
  ]);
  const parseJson = (value) => JSON.parse(value.charCodeAt(0) === 0xfeff ? value.slice(1) : value);
  const dictionary = parseJson(source);
  assert.ok(!dictionary['プロジェクトを選択または作成します。'] || dictionary['プロジェクトを選択または作成します。'] === 'Select or create a project.');
  assert.equal(dictionary['このJSONを修復する'], 'Repair this JSON');
  assert.equal(dictionary['Ctrl+Nで新しいSession、Ctrl+Kでセッション検索（依頼欄ではインラインコード）、Ctrl+Lで依頼欄へ移動、Ctrl+,で設定と会話を切替。依頼欄ではCtrl+Enterで送信、Ctrl+B／Ctrl+I／Ctrl+KでMarkdown書式を切替。ウィンドウ操作は依頼欄と検索欄で有効、ほかのフォーム入力中は無効です。'].startsWith('Ctrl+N'), true);
  const translate = createLocaleTextTranslator(parseJson(jaSource), parseJson(enSource), dictionary);
  for (const literal of ['配置済みGGUFモデル', '共有モデルパラメータプリセット', '接続プロファイルを管理',
    'MCPサーバー設定のJSON配列', 'OpenAPI server設定のJSON配列', 'SearXNG互換API endpoint',
    '作業領域のメディア', '音声認識モデル（.bin／.gguf）を選択']) {
    assert.notEqual(translate(literal), literal, `Settings UI translation is missing for: ${literal}`);
  }
  const html = await readFile(path.join(repositoryRoot, 'src', 'electron', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /プロジェクトを選択または作成します。/u, '不要なプロジェクト導入案内を表示しないでください');
  const staticJapaneseFragments = [...new Set([...html.matchAll(/>([^<>]+)</gu)].map((match) => match[1].trim())
    .filter((value) => /[ぁ-んァ-ン一-龯]/u.test(value)))];
  for (const fragment of staticJapaneseFragments) {
    assert.notEqual(translate(fragment), fragment, `Static HTML text is missing an English translation: ${fragment}`);
  }
  for (const attribute of ['placeholder', 'title', 'aria-label', 'data-tooltip']) {
    const attributeValues = [...new Set([...html.matchAll(new RegExp(`\\b${attribute}=(?:"([^"]*)"|'([^']*)')`, 'gu'))]
      .map((match) => (match[1] ?? match[2]).replaceAll('&lt;', '<').replaceAll('&gt;', '>')
        .replaceAll('&quot;', '"').replaceAll('&amp;', '&'))
      .filter((value) => /[ぁ-んァ-ン一-龯]/u.test(value)))];
    for (const value of attributeValues) {
      assert.notEqual(translate(value), value, `Static HTML ${attribute} is missing an English translation: ${value}`);
    }
  }
});

test('OpenAPIの動的状態表示用辞書は状態文言と件数書式を解決し入力値は保持する', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const source = await readFile(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json'), 'utf8');
  const dictionary = JSON.parse(source);
  const translate = createLocaleTextTranslator({}, {}, dictionary);
  const formatUi = createLocalizedTemplateTag(translate);
  assert.equal(translate('OpenAPI仕様を取得しています。'), 'Loading the OpenAPI specification.');
  assert.equal(translate('{count} 件の操作を読み込みました。').replace('{count}', '3'), 'Loaded 3 operations.');
  assert.equal(translate('example-server'), 'example-server');
  assert.equal(translate('ユーザー入力'), 'ユーザー入力');
  assert.equal(formatUi`「${'作業名 {0}'}」に新しいSessionを作成します。現在の未送信依頼は破棄され、元に戻せません。`,
    'Create a new session in “作業名 {0}”? The unsent request will be discarded and cannot be recovered.');
  assert.equal(formatUi`モデル比較を保存しました。候補 ${2}件、失敗 ${1}件。元の選択は維持されています。`,
    'Model comparison saved: 2 candidates, 1 failures. The original selection was preserved.');
});

test('Session検索の完了・0件状態を選択localeで表示し、件数引数を正しく埋め込む', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [source, jaSource, enSource, fallbackSource] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'ja.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'en.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json'), 'utf8'),
  ]);
  const parseJson = (value) => JSON.parse(value.charCodeAt(0) === 0xfeff ? value.slice(1) : value);
  const fallback = parseJson(fallbackSource);
  const translate = createLocaleTextTranslator(parseJson(jaSource), parseJson(enSource), fallback);
  const formatUi = createLocalizedTemplateTag(translate);
  assert.equal(formatUi`${2}件のプロジェクト、${5}件のセッションが一致しました。`, '2 projects and 5 sessions match.');
  assert.equal(translate('一致するセッションはありません。'), 'No matching sessions.');
  assert.match(source, /projectSessionSearchStatus\.textContent\s*=\s*formatSessionSearchStatus\(\{[\s\S]{0,240}formatJapanese:\s*\(projectCount, sessionCount\)\s*=>\s*formatUi`\$\{projectCount\}件のプロジェクト、\$\{sessionCount\}件のセッションが一致しました。`/u);
  assert.match(source, /projectSessionSearchStatus\.textContent\s*=\s*translate\('一致するセッションはありません。'\)/u);
});

test('MCPとOpenAPIのserver optionは無効状態ラベルだけを翻訳し、設定名を保持する', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [mcpSource, openApiSource, jaSource, enSource, fallbackSource] = await Promise.all([
    ...['mcp-ui.js', 'openapi-ui.js'].map((name) => readFile(path.join(repositoryRoot, 'src', 'electron', name), 'utf8')),
    readFile(path.join(repositoryRoot, 'locales', 'ja.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'en.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json'), 'utf8'),
  ]);
  const parseJson = (value) => JSON.parse(value.charCodeAt(0) === 0xfeff ? value.slice(1) : value);
  const translate = createLocaleTextTranslator(parseJson(jaSource), parseJson(enSource), parseJson(fallbackSource));
  assert.equal(translate('（無効）'), '(disabled)');
  for (const [name, source] of [['MCP', mcpSource], ['OpenAPI', openApiSource]]) {
    assert.match(source, /\$\{server\.name\}\$\{server\.enabled\s*\?\s*''\s*:\s*translate\('（無効）'\)\}/u,
      `${name} server names stay intact while the disabled marker follows the UI locale`);
  }
  assert.equal(`local-server ${translate('（無効）')}`, 'local-server (disabled)');
});

test('Session flagの操作名と保存結果を状態ごとに選択localeで表示する', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [source, jaSource, enSource, fallbackSource] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'ja.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'en.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json'), 'utf8'),
  ]);
  const parseJson = (value) => JSON.parse(value.charCodeAt(0) === 0xfeff ? value.slice(1) : value);
  const translate = createLocaleTextTranslator(parseJson(jaSource), parseJson(enSource), parseJson(fallbackSource));
  const labels = ['固定を解除', 'セッションを固定', '既読にする', '未読にする', 'アーカイブから復元', 'アーカイブ'];
  const statuses = ['セッションを固定しました。', 'セッションの固定を解除しました。',
    'セッションを未読にしました。', 'セッションを既読にしました。', 'セッションをアーカイブしました。', 'セッションを復元しました。'];
  for (const value of [...labels, ...statuses]) assert.notEqual(translate(value), value, `Session flag UI translation is missing: ${value}`);
  assert.match(source, /\['pinned', !session\.pinned, session\.pinned \? '固定を解除' : 'セッションを固定'\]/u);
  assert.match(source, /flag === 'pinned' \? translate\(value \? 'セッションを固定しました。' : 'セッションの固定を解除しました。'\)/u);
  assert.match(source, /translate\(value \? 'セッションを未読にしました。' : 'セッションを既読にしました。'\)/u);
});

test('会話ファイル保存の成功・取消・失敗を選択localeで通知する', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [source, jaSource, enSource, fallbackSource] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'ja.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'en.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json'), 'utf8'),
  ]);
  const parseJson = (value) => JSON.parse(value.charCodeAt(0) === 0xfeff ? value.slice(1) : value);
  const translate = createLocaleTextTranslator(parseJson(jaSource), parseJson(enSource), parseJson(fallbackSource));
  const formatUi = createLocalizedTemplateTag(translate);
  assert.equal(formatUi`「${'New session'}」の会話を${'New session.json'}に保存しました。`,
    'Saved the conversation “New session” to New session.json.');
  assert.equal(translate('ファイルへの保存をキャンセルしました。'), 'File save was cancelled.');
  assert.equal(formatUi`「${'New session'}」の会話をファイルに保存できませんでした。`,
    'Could not save the conversation “New session” to a file.');
  assert.equal(formatUiTranslation(parseJson(enSource), 'gui_file_save_cancelled'), 'File save was cancelled.');
  assert.match(source, /result\.status === 'saved'[\s\S]{0,150}\?\s*formatUiTranslation\(localeData\.targetLocale, 'gui_conversation_export_file_status', session\.title, result\.fileName\)[\s\S]{0,100}:\s*formatUiTranslation\(localeData\.targetLocale, 'gui_file_save_cancelled'\)/u);
});

test('MCP確認dialogのUIラベルとresource URI見出しを翻訳し、server由来値は保持する', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [source, jaSource, enSource, fallbackSource] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'mcp-ui.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'ja.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'en.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json'), 'utf8'),
  ]);
  const parseJson = (value) => JSON.parse(value.charCodeAt(0) === 0xfeff ? value.slice(1) : value);
  const translate = createLocaleTextTranslator(parseJson(jaSource), parseJson(enSource), parseJson(fallbackSource));
  const formatUi = createLocalizedTemplateTag(translate);
  assert.equal(formatUi`サーバー: ${'local-server'}\nツール: ${'Display name'} (${ 'lookup' })\n${'Tool description'}`,
    'Server: local-server\nTool: Display name (lookup)\nTool description');
  assert.equal(formatUi`読み込み先URI: ${'file:///local/private/resource'}`, 'Resource URI: file:///local/private/resource');
  assert.match(source, /confirmationSummary\.textContent\s*=\s*formatUi`サーバー:/u);
  assert.match(source, /resourceUri\.textContent\s*=\s*descriptor\s*\?\s*formatUi`読み込み先URI:/u);
});

test('Rendererの製品UI文字列は辞書で英語化し、外部データ出力は直接保持する', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [projectSource, mcpSource, openApiSource, fallbackSource, jaSource, enSource] = await Promise.all([
    ...['project-ui.js', 'mcp-ui.js', 'openapi-ui.js'].map((name) => readFile(path.join(repositoryRoot, 'src', 'electron', name), 'utf8')),
    readFile(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'ja.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'en.json'), 'utf8'),
  ]);
  const parseJson = (value) => JSON.parse(value.charCodeAt(0) === 0xfeff ? value.slice(1) : value);
  const fallback = parseJson(fallbackSource);
  const translate = createLocaleTextTranslator(parseJson(jaSource), parseJson(enSource), fallback);
  for (const [name, source] of [['Project', projectSource], ['MCP', mcpSource], ['OpenAPI', openApiSource]]) {
    if (name !== 'Project') assert.match(source, /initialize\w+\(document, bridge, translate = \(value\) => value, reactRuntime(?:, settingsEditor)?\)/u, `${name} accepts a UI translator`);
    for (const line of source.split(/\r?\n/u).filter((item) => /(?:Status|status)\.textContent\s*=/.test(item))) {
      if (/['"][ぁ-んァ-ン一-龯]/u.test(line)) {
        assert.match(line, /translate\(/u, `${name} product status literals must be translated: ${line.trim()}`);
      }
    }
    for (const [, literal] of source.matchAll(/translate\('([^']+)'\)/gu)) {
      if (/[ぁ-んァ-ン一-龯]/u.test(literal) || Object.hasOwn(fallback, literal)) {
        assert.notEqual(translate(literal), literal, `${name} translation is missing for: ${literal}`);
      } else {
        assert.equal(translate(literal), literal, `${name} language-neutral label changed unexpectedly: ${literal}`);
      }
    }
  }
  for (const line of projectSource.split(/\r?\n/u)) {
    if (!line.includes('formatUi`') || (line.match(/`/gu) ?? []).length !== 2) continue;
    const rawTemplate = line.split('formatUi`', 2)[1].split('`', 1)[0];
    let placeholderIndex = 0;
    const sourceTemplate = rawTemplate.replace(/\$\{[^}]*\}/gu, () => `{${placeholderIndex++}}`);
    if (/[ぁ-んァ-ン一-龯]/u.test(sourceTemplate)) {
      assert.notEqual(translate(sourceTemplate), sourceTemplate, `Formatted Project UI text is missing an English entry: ${sourceTemplate}`);
    }
  }
  for (const line of projectSource.split(/\r?\n/u).filter((item) => /\.textContent\s*=\s*'[^']*[ぁ-んァ-ン一-龯]/u.test(item))) {
    assert.match(line, /translate\(/u, `Project product text literals must use the selected locale: ${line.trim()}`);
  }
  for (const line of projectSource.split(/\r?\n/u).filter((item) => /\.textContent\s*=/.test(item) && item.includes('`'))) {
    assert.match(line, /formatUi`/u, `Project template text must use the localized formatter: ${line.trim()}`);
  }
  for (const literal of ['この依頼から分岐', '追加の質問を提案', 'この回答を改訂', '読み上げ', 'お気に入りに追加',
    'お気に入りを解除', '選択中の回答', '選択した依頼から分岐セッションを作成しました。',
    '分岐を作成できませんでした。会話の状態と選択したターンのsnapshotを確認してください。',
    '回答候補のお気に入り状態を保存できませんでした。', '回答を選択できませんでした。最新の会話状態とsnapshotを確認してください。',
    'ローカルモデルで翻訳しています。', '翻訳結果を表示しました。会話には保存していません。',
    'JSONを修復しました。修復前のファイルはバックアップとして保存されています。', '設定済み（一覧に未検出）: {0}', '{0}モデルを選択しています。']) {
    assert.notEqual(translate(literal), literal, `Primary conversation UI translation is missing for: ${literal}`);
  }
  assert.match(projectSource, /jsonRepair\.onCompleted\([\s\S]{0,350}document\.querySelector\('#json-repair-status'\)\.textContent\s*=\s*formatUiTranslation\(localeData\.targetLocale, 'gui_json_repair_success'\)/u);
  assert.doesNotMatch(projectSource.match(/jsonRepair\.onCompleted\([\s\S]{0,450}?\n\}\);/u)?.[0] ?? '', /result\.backup_path/u,
    'Repair completion status should not expose a full local filesystem path.');
  for (const literal of ['{0}件の参考文書を選択しました。', '起動中（PID {0}）', '選択中: {0}', 'タグ: {0}',
    '{0}件見つかりました。', '{0}件の未検証検索結果を取得しました。']) {
    assert.notEqual(translate(literal), literal, `Dynamic UI status translation is missing for: ${literal}`);
  }
  for (const literal of ['クイックリクエストを管理', 'クイックリクエストを保存', '取込内容を統合して確認',
    '比較を中止', '比較中…', '比較プロファイルを2〜4件選択してください。', '選択したプロファイルで比較を実行',
    '改訂した回答候補を保存しました。元の回答も残っています。', '回答候補を保存できませんでした。対象回答の状態を確認してください。']) {
    assert.notEqual(translate(literal), literal, `Workflow dialog translation is missing for: ${literal}`);
  }
  for (const literal of ['表示設定を保存しました。', '画面テーマを保存しました。', '補完候補を下書きへ追加しました。送信前に編集できます。',
    '選択したローカルモデルで翻訳しています。', '翻訳に失敗しました。ローカルモデルの接続と応答を確認してください。',
    'セッションを作成しました。', 'セッションは作成されましたが、選択を完了できませんでした。',
    '会話履歴を読み込めませんでした。', '参考文書を外しました。']) {
    assert.notEqual(translate(literal), literal, `Project operation status translation is missing for: ${literal}`);
  }
  for (const literal of ['音声認識モデルなし', 'Embeddingモデルなし', '配置済みモデル一覧を読み込めませんでした。モデルディレクトリを確認してください。',
    'モデル設定を保存しました。次の生成から適用されます。', '個人プリセットを保存して選択しました。',
    '接続プロファイルを保存できませんでした。ループバックホスト、APIパス、トークナイザー契約、メディアの入力能力を確認してください。']) {
    assert.notEqual(translate(literal), literal, `Model settings translation is missing for: ${literal}`);
  }
  for (const literal of ['プロンプトの取込をキャンセルしました。設定は変更されていません。', '作業プロフィールを読み込めませんでした。保存ファイルを確認してください。',
    '会話をインポートしました。', '録音を文字起こししています。', 'Web検索設定を保存しました。', 'ページを読み込んでいます。']) {
    assert.notEqual(translate(literal), literal, `Import or media status translation is missing for: ${literal}`);
  }
  assert.match(mcpSource, /callResult\.textContent\s*=\s*JSON\.stringify\(response/u);
  assert.match(mcpSource, /confirmationSummary\.textContent\s*=\s*formatUi`サーバー:/u);
  assert.match(openApiSource, /resultDisplay\.textContent\s*=\s*resultText/u);
  assert.match(projectSource, /webPagePreview\.textContent\s*=\s*formatUi`\$\{currentWebPage\.title\}/u);
});

test('RendererはIPCで受け取ったlocale辞書から翻訳関数を作り、存在しないIPC関数を要求しない', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const source = await readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8');
  assert.match(source, /const localizedUi = localizeStaticDocument\(/u);
  assert.match(source, /const translate = localizedUi\.translate;/u);
  assert.match(source, /createLocalizedTemplateTag\(translate\)/u);
  assert.doesNotMatch(source, /localeData\.translate/u);
  assert.doesNotMatch(source, /const translate = document\.createElement\('button'\)/u);
});


test('日本語の製品画面ではディレクトリの表記を統一する', async () => {
  const directory = new URL('../../src/electron/', import.meta.url);
  const files = (await readdir(directory)).filter(name => /\.(?:js|html)$/u.test(name));
  const sources = await Promise.all(files.map(name => readFile(new URL(name, directory), 'utf8')));
  for (let index = 0; index < files.length; index++) {
    assert.doesNotMatch(sources[index], /フォルダー?/u, files[index]);
  }
  const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('ユーザーデータディレクトリを開く'));
});
