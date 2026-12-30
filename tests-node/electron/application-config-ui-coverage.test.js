import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectStartupParametersEditor } from '../../src/electron/startup-parameters-editor.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const defaults = JSON.parse(readFileSync(path.join(root, 'config.json'), 'utf8'));
const html = readFileSync(path.join(root, 'src/electron/index.html'), 'utf8');
const preload = readFileSync(path.join(root, 'src/electron/preload.cjs'), 'utf8');
const main = readFileSync(path.join(root, 'src/electron/main.js'), 'utf8');
const ipc = readFileSync(path.join(root, 'src/electron/project-ipc.js'), 'utf8');
const projectUi = readFileSync(path.join(root, 'src/electron/project-ui.js'), 'utf8');

test('起動引数は共通ヘッダーと一行の入力、削除アイコンを持ち追加は末尾に行う', () => {
  class Element extends EventTarget {
    constructor(doc, tag) { super(); this.ownerDocument = doc; this.tag = tag; this.children = []; this.attributes = {}; }
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(...nodes) { this.children = nodes; }
    setAttribute(key, value) { this.attributes[key] = value; }
    before(node) { this.previous = node; }
    querySelector(tag) { return this.children.find(node => node.tag === tag); }
    focus() {}
    get lastElementChild() { return this.children.at(-1); }
  }
  const doc = { createElement(tag) { return new Element(this, tag); } };
  const container = doc.createElement('div'), json = doc.createElement('textarea');
  const add = doc.createElement('button'), save = doc.createElement('button');
  json.value = JSON.stringify([{ name: '--first', value: 2 }, { name: '--flag' }]);
  const editor = connectStartupParametersEditor({ container, json, add, save, translate: String });
  editor.load();
  assert.deepEqual(container.previous.children.map(node => node.textContent), ['引数名', '値の型', '値', '']);
  assert.deepEqual(container.children[0].children.map(node => node.tag), ['button', 'input', 'select', 'input', 'button']);
  const remove = container.children[0].children.at(-1);
  assert.equal(remove.attributes['data-icon'], 'trash');
  assert.equal(remove.attributes['aria-label'], '引数を削除');
  editor.addParameter();
  assert.deepEqual(JSON.parse(json.value).map(item => item.name), ['--first', '--flag', '']);
});

test('最近のセッションの既定表示数は10件', () => {
  assert.equal(defaults.gui.recent_sessions_max, 10);
});

function leafPaths(value, prefix = '', result = []) {
  for (const [key, item] of Object.entries(value)) {
    const current = prefix ? `${prefix}.${key}` : key;
    if (item && typeof item === 'object' && !Array.isArray(item)) leafPaths(item, current, result);
    else result.push(current);
  }
  return result;
}

test('初期設定の全項目が意味に沿った設定画面の入力経路へ接続される', () => {
  const covered = new Set([...html.matchAll(/data-config-path="([^"]+)"/gu)].map((match) => match[1]));
  for (const pathValue of ['gui.theme', 'gui.density', 'gui.font_family', 'gui.sidebar_open', 'gui.details_open', 'gui.sidebar_width', 'gui.details_width', 'gui.palette_shortcut', 'gui.font_scale', 'gui.conversation_width', 'gui.roleplay_icon_size', 'gui.reduce_motion', 'gui.auto_scroll',
    'gui.background_image', 'gui.background_folders', 'gui.background_view.x', 'gui.background_view.y',
    'gui.background_view.scale', 'gui.background_view.playing', 'gui.background_view.autoSelect', 'gui.panel_opacity', 'gui.panel_blur', 'gui.panel_blur_disabled',
    'integrations.web_search.enabled', 'integrations.web_search.endpoint', 'integrations.web_search.maximum_results', 'integrations.mcp_servers', 'integrations.openapi_servers',
    'core_workflow_enabled']) covered.add(pathValue);
  // KoboldCppは汎用config入力ではなく、検証・保存を備える専用モデル設定フォームで編集する。
  assert.match(html, /id="model-settings-form"/u);
  const modelFieldControls = {
    'koboldcpp.server.host': 'model-profile-host', 'koboldcpp.server.port': 'model-profile-port',
    'koboldcpp.server.generate_path': 'model-profile-generate-path', 'koboldcpp.server.protocol': 'model-profile-protocol',
    'koboldcpp.server.model_id': 'model-profile-model-id', 'koboldcpp.server.token_count_path': 'model-profile-token-path',
    'koboldcpp.server.token_count_request_format': 'model-profile-token-format',
    'koboldcpp.server.token_count_response_field': 'model-profile-token-field',
    'koboldcpp.server.embedding_model_id': 'model-profile-embedding-id', 'koboldcpp.server.embedding_path': 'model-profile-embedding-path',
    'koboldcpp.server.input_media_types': 'model-profile-media-types',
    'koboldcpp.paths.install_directory': 'koboldcpp-install-directory',
    'koboldcpp.paths.model_directories': 'koboldcpp-model-file-directory-add',
    'koboldcpp.paths.transcription_model_directories': 'koboldcpp-transcription-model-directory-add',
    'koboldcpp.paths.embedding_model_directories': 'koboldcpp-embedding-model-directory-add',
    'koboldcpp.paths.model_file': 'koboldcpp-model-file-list',
    'koboldcpp.paths.transcription_model_file': 'koboldcpp-transcription-model-list',
    'koboldcpp.paths.embedding_model_file': 'koboldcpp-embedding-model-list',
    'koboldcpp.paths.executable': 'koboldcpp-executable', 'koboldcpp.startup_parameters': 'koboldcpp-startup-parameters',
    'koboldcpp.release_tag': 'koboldcpp-release-tag', 'koboldcpp.sha256': 'koboldcpp-sha256',
    'koboldcpp.thinking_enabled': 'model-thinking-enabled', 'koboldcpp.connection_profiles': 'model-profile-editor-form',
    'koboldcpp.active_connection_profile_id': 'model-profile-select',
    'koboldcpp.request_parameters.context_size': 'model-parameter-grid',
    'koboldcpp.request_parameters.max_tokens': 'model-parameter-grid',
    'koboldcpp.request_parameters.temperature': 'model-parameter-grid',
    'koboldcpp.request_parameters.top_p': 'model-parameter-grid', 'koboldcpp.request_parameters.top_k': 'model-parameter-grid',
    'koboldcpp.request_parameters.presence_penalty': 'model-parameter-grid',
    'koboldcpp.request_parameters.frequency_penalty': 'model-parameter-grid',
    'koboldcpp.request_parameters.repetition_penalty': 'model-parameter-grid',
    'koboldcpp.request_parameters.seed': 'model-parameter-grid', 'koboldcpp.request_parameters.stop': 'model-parameter-stop',
  };
  for (const [pathValue, controlId] of Object.entries(modelFieldControls)) {
    assert.match(html, new RegExp(`id="${controlId}"`), `KoboldCpp setting must have a visible editor: ${pathValue}`);
  }
  assert.match(html, /id="koboldcpp-startup-parameters"[^>]*data-config-path="koboldcpp\.startup_parameters"[^>]*data-config-format="json"/u);
  assert.match(projectUi, /control\.dataset\.configFormat === 'json'[\s\S]*?JSON\.parse\(control\.value\)/u);
  assert.match(main, /resolveKoboldCppRuntimePaths\(\{ configurationRoot,[\s\S]{0,100}settings: appConfig\.koboldcpp/u);
  assert.match(main, /createKoboldCppManagedInstallationInspector\(\{[\s\S]{0,300}resolveExecutable: resolveInstalledKoboldCppExecutable/u);
  assert.match(main, /getSettings: async \(\) => applyKoboldExecutionResources\(structuredClone\(appConfig\.koboldcpp\)/u);
  assert.match(main, /release_tag: installation\.releaseTag, sha256: installation\.sha256/u);
  assert.match(main, /configurationSettings\.update\(\(current\) => \{[\s\S]*?koboldcpp: \{ \.\.\.current\.koboldcpp, paths: \{ \.\.\.current\.koboldcpp\.paths, \.\.\.modelPaths \}/u,
    'モデル設定保存は同じ設定取引を使い、実行ファイル設定を保持する');
  assert.match(main, /const modelSettings = appConfig\.koboldcpp/u);
  assert.match(main, /saveSettings: async \(candidate\) => \{\s*await configurationSettings\.update/u);
  assert.match(main, /selection: appConfig\.gui\.theme/u);
  assert.match(main, /integrations\.web_search/u);
  assert.match(main, /integrations\.openapi_servers/u);
  assert.match(main, /readCurrent: \(\) => appConfig/u);
  assert.match(main, /saveApplicationConfig\(candidate\)/u);
  for (const leaf of leafPaths(defaults.koboldcpp, 'koboldcpp')) {
    assert.equal(Object.hasOwn(modelFieldControls, leaf), true, `Missing explicit KoboldCpp control mapping: ${leaf}`);
  }
  for (const leaf of leafPaths(defaults)) {
    // ロール・モデル別の項目名は実行時データであり、固定の設定欄を要求しない。
    if (['koboldcpp.', 'role_contracts.', 'agent_harness.', 'gui_themes.', 'model_parameter_presets.',
      'generation_profiles.roles.', 'generation_profiles.models.']
      .some((prefix) => leaf.startsWith(prefix))) continue;
    assert.equal(covered.has(leaf), true, `Missing GUI setting: ${leaf}`);
  }
  assert.deepEqual(Object.keys(defaults.gui).sort(), ['auto_scroll', 'background_folders', 'background_image', 'background_view', 'panel_opacity', 'panel_blur', 'panel_blur_disabled', 'conversation_width', 'font_scale', 'font_family', 'roleplay_icon_size', 'recent_sessions_max', 'reduce_motion', 'theme', 'density', 'sidebar_open', 'details_open', 'sidebar_width', 'details_width', 'palette_shortcut', 'show_request_time', 'show_answer_time', 'show_generation_duration', 'time_on_hover', 'show_workflow_details', 'prompt_inspection', 'stream_fade_enabled', 'stream_interval_ms', 'stream_fade_ms'].sort());
  assert.ok(html.includes('id="gui-font-family"'));
  assert.match(projectUi, /guiFontFamily\.addEventListener\('change', saveGuiDisplaySettings\)/u);
  for (const id of ['gui-density', 'workspace-project-toggle', 'workspace-details-toggle', 'workspace-project-resize', 'workspace-details-resize']) assert.ok(html.includes(`id="${id}"`));
  assert.doesNotMatch(html, /id="workspace-(?:sidebar|details)-width"|id="workspace-settings-open"/u);
  const detailsPanel = html.match(/<aside id="workspace-details"[\s\S]*?<\/aside>/u)?.[0] ?? '';
  assert.doesNotMatch(detailsPanel, /data-detail-(?:tab|page)|workspace-details-tabs/u);
  assert.doesNotMatch(detailsPanel, /workspace-detail-title|workspace-summary-open|workspace-branch-open/u);
  for (const id of ['workspace-execution-status', 'workspace-artifacts-empty']) {
    assert.ok(detailsPanel.includes(`id="${id}"`));
  }
  assert.match(html, /id="gui-roleplay-icon-size"[^>]*min="24"[^>]*max="128"[^>]*step="8"/u);
  assert.match(projectUi, /roleplayIconSize: Number\(guiRoleplayIconSize\.value\)/u);
  assert.deepEqual(Object.keys(defaults.integrations).sort(), ['mcp_servers', 'openapi_servers', 'web_search'].sort());
  for (const legacyKey of ['gui_theme', 'gui_font_scale', 'gui_conversation_width', 'gui_reduce_motion', 'gui_auto_scroll',
    'web_search', 'mcp_servers', 'openapi_servers']) assert.equal(Object.hasOwn(defaults, legacyKey), false, `Legacy config key remains: ${legacyKey}`);
  assert.match(html, /id="core-workflow-enabled"/u);
  assert.match(html, /id="config-reset-open"/u);
  assert.match(html, /id="config-reset-confirm"/u);
  assert.match(preload, /configuration: Object\.freeze/u);
  assert.match(ipc, /configurationSettings\.reset\(\)/u);
  assert.equal(readFileSync(path.join(root, 'config.json'), 'utf8').includes('core_workflow_enabled'), true);
});
