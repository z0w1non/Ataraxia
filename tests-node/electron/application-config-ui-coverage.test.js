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
  for (const pathValue of ['gui_theme', 'gui_font_scale', 'gui_conversation_width', 'gui_reduce_motion', 'gui_auto_scroll',
    'web_search.enabled', 'web_search.endpoint', 'web_search.maximum_results', 'mcp_servers', 'openapi_servers',
    'core_workflow_enabled']) covered.add(pathValue);
  for (const leaf of leafPaths(defaults)) assert.equal(covered.has(leaf), true, `Missing GUI setting: ${leaf}`);
  assert.match(html, /id="core-workflow-enabled"/u);
  assert.match(html, /id="config-reset-open"/u);
  assert.match(html, /id="config-reset-confirm"/u);
  assert.match(preload, /configuration: Object\.freeze/u);
  assert.match(ipc, /configurationSettings\.reset\(\)/u);
  assert.equal(readFileSync(path.join(root, 'configs/config.defaults.json'), 'utf8').includes('core_workflow_enabled'), true);
});
