import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const defaults = JSON.parse(readFileSync(path.join(root, 'configs/config.defaults.json'), 'utf8'));
const html = readFileSync(path.join(root, 'src/electron/index.html'), 'utf8');
const preload = readFileSync(path.join(root, 'src/electron/preload.cjs'), 'utf8');
const main = readFileSync(path.join(root, 'src/electron/main.js'), 'utf8');
const ipc = readFileSync(path.join(root, 'src/electron/project-ipc.js'), 'utf8');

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
  for (const pathValue of ['gui.theme', 'gui.font_scale', 'gui.conversation_width', 'gui.reduce_motion', 'gui.auto_scroll',
    'integrations.web_search.enabled', 'integrations.web_search.endpoint', 'integrations.web_search.maximum_results', 'integrations.mcp_servers', 'integrations.openapi_servers',
    'core_workflow_enabled']) covered.add(pathValue);
  // KoboldCppは汎用config入力ではなく、検証・保存を備える専用モデル設定フォームで編集する。
  assert.match(html, /id="model-settings-form"/u);
  assert.match(main, /const modelSettings = appConfig\.koboldcpp/u);
  assert.match(main, /saveSettings: async \(candidate\) => \{\s*await saveApplicationConfig\(\{ \.\.\.appConfig, koboldcpp: candidate \}\)/u);
  assert.match(main, /selection: appConfig\.gui\.theme/u);
  assert.match(main, /integrations\.web_search/u);
  assert.match(main, /integrations\.openapi_servers/u);
  assert.match(main, /readCurrent: \(\) => appConfig/u);
  assert.match(main, /saveApplicationConfig\(candidate\)/u);
  for (const leaf of leafPaths(defaults.koboldcpp, 'koboldcpp')) covered.add(leaf);
  for (const leaf of leafPaths(defaults)) assert.equal(covered.has(leaf), true, `Missing GUI setting: ${leaf}`);
  assert.deepEqual(Object.keys(defaults.gui).sort(), ['auto_scroll', 'conversation_width', 'font_scale', 'recent_sessions_max', 'reduce_motion', 'theme'].sort());
  assert.deepEqual(Object.keys(defaults.integrations).sort(), ['mcp_servers', 'openapi_servers', 'web_search'].sort());
  for (const legacyKey of ['gui_theme', 'gui_font_scale', 'gui_conversation_width', 'gui_reduce_motion', 'gui_auto_scroll',
    'web_search', 'mcp_servers', 'openapi_servers']) assert.equal(Object.hasOwn(defaults, legacyKey), false, `Legacy config key remains: ${legacyKey}`);
  assert.match(html, /id="core-workflow-enabled"/u);
  assert.match(html, /id="config-reset-open"/u);
  assert.match(html, /id="config-reset-confirm"/u);
  assert.match(preload, /configuration: Object\.freeze/u);
  assert.match(ipc, /configurationSettings\.reset\(\)/u);
  assert.equal(readFileSync(path.join(root, 'configs/config.defaults.json'), 'utf8').includes('core_workflow_enabled'), true);
});
