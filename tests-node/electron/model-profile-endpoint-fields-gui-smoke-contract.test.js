import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const runner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
const report = await readFile(new URL('../electron/gui-smoke-report.js', import.meta.url), 'utf8');
const start = source.indexOf("const manager = document.querySelector('#model-profile-manager');");
const end = source.indexOf("return {\n            loaded: true, saved: true, profileSwitched:", start);
const flow = source.slice(start, end);

test('モデル接続profileのendpoint項目はGUIから保存・読戻しされsmoke gateへ届く', () => {
  assert.match(flow, /#model-profile-generate-path/u, '生成endpoint pathを実GUIから操作してください');
  assert.match(flow, /#model-profile-token-path/u, 'token count endpoint pathを実GUIから操作してください');
  assert.match(flow, /#model-profile-embedding-id/u, 'embedding model IDを実GUIから操作してください');
  assert.match(flow, /#model-profile-embedding-path/u, 'embedding endpoint pathを実GUIから操作してください');
  assert.match(flow, /modelProfileEndpointPathsRoundTrip/u, '保存後のprofile値を再読込して照合してください');
  assert.match(flow, /modelProfileEndpointFieldsLayout/u, '実DOM矩形からendpoint欄の配置規則を検証してください');
  assert.match(source, /modelProfileEndpointFieldsLayout:[\s\S]*?modelSettingsResult\.modelProfileEndpointFieldsLayout/u, '配置判定をsmoke gateへ接続してください');
  assert.match(runner, /modelProfileEndpointFieldsGeometry:[\s\S]*?result\.modelProfileEndpointFieldsGeometry/u, '実測矩形をsummaryに記録してください');
  assert.match(report, /modelProfileEndpointFields:[\s\S]*?result\.modelProfileEndpointFieldsGeometry/u, '座標値を縮約した検査結果へ出してください');
  assert.match(source, /modelProfileEndpointPathsRoundTrip:[\s\S]*?modelSettingsResult\.modelProfileEndpointPathsRoundTrip/u, '結果をsmoke gateへ接続してください');
  assert.match(runner, /modelProfileEndpointPathsRoundTrip:[\s\S]*?result\.modelProfileEndpointPathsRoundTrip/u, '結果をsummaryに記録してください');
});
