import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const report = await readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8');

test('初期プロジェクト読込はメディア状態の初期化後に開始する', () => {
  const startup = renderer.indexOf('\nawait loadGuiTheme();');
  assert.ok(startup > renderer.indexOf('let microphoneAdapter;'));
  assert.ok(startup > renderer.indexOf('let capturedMicrophoneMedia;'));
  assert.ok(startup < renderer.indexOf('\nawait refreshProjects();'));
});

test('Session切替後に完了するマイク録音・文字起こし結果を別SessionのUIへ反映しない', () => {
  const recording = renderer.slice(renderer.indexOf('async function storeMicrophoneRecording'),
    renderer.indexOf('async function runWorkspaceMediaTool'));
  const start = renderer.slice(renderer.indexOf("mediaMicrophoneStart.addEventListener('click'"),
    renderer.indexOf("mediaMicrophoneStop.addEventListener('click'"));
  const stop = renderer.slice(renderer.indexOf("mediaMicrophoneStop.addEventListener('click'"),
    renderer.indexOf("mediaMicrophoneTranscribe.addEventListener('click'"));
  const transcribe = renderer.slice(renderer.indexOf("mediaMicrophoneTranscribe.addEventListener('click'"),
    renderer.indexOf("mediaToolResult.addEventListener('input'"));
  const selectSession = renderer.slice(renderer.indexOf('async function selectSession'),
    renderer.indexOf('async function createProjectSession'));

  assert.ok(/expectedSelectionRevision\s*=\s*sessionSelectionRevision/u.test(recording),
    '録音の完了処理へ開始時のSession選択世代を渡してください');
  assert.ok(recording.indexOf('if (expectedSelectionRevision !== sessionSelectionRevision) return;')
    < recording.indexOf('capturedMicrophoneMedia ='),
    '非同期の録音変換後、UIと保存先を更新する前に選択世代を照合してください');
  assert.ok(/const selectionRevision = sessionSelectionRevision/u.test(start)
    && /onLimit:\s*\(blob\)\s*=>\s*storeMicrophoneRecording\(blob, selectionRevision\)/u.test(start),
  '自動停止録音のcallbackに開始時のSession世代を保持してください');
  assert.ok(/selectionRevision !== sessionSelectionRevision[\s\S]{0,120}await microphoneAdapter\.stop\(\)/u.test(start),
    '録音開始中にSessionが切り替わったら許可待ち完了後に録音を停止してください');
  assert.ok(/const selectionRevision = sessionSelectionRevision/u.test(stop)
    && /selectionRevision !== sessionSelectionRevision/u.test(stop),
  '手動停止がSession切替と競合しても旧録音を保持しないでください');
  assert.ok(/const selectionRevision = sessionSelectionRevision/u.test(transcribe)
    && /selectionRevision !== sessionSelectionRevision[\s\S]{0,180}mediaToolResult\.value/u.test(transcribe),
  '文字起こし結果を共有欄へ表示する前に開始時のSession世代を確認してください');
  assert.ok(/mediaCaptionRun\.disabled = sessionIsRunning/u.test(selectSession)
    && /mediaTranscriptionRun\.disabled = sessionIsRunning/u.test(selectSession),
  'Session切替時に旧処理でdisabledのままのWorkspace操作を新Session状態へ戻してください');
});

test('可視GUI smokeは遅延した実マイク操作をSession切替・復帰と同じ経路で検証する', () => {
  assert.ok(main.includes('guiSmokeMediaTranscriptionGate') && main.includes('mediaSessionSwitchGateStarted'),
    'Fake文字起こしを停止させて切替時点を決定的に作ってください');
  assert.ok(main.includes('#media-microphone-transcribe') && main.includes('targetOperationReenabled')
    && main.includes('staleResultSuppressed') && main.includes('sourceRestored'),
  '実マイクUIから開始した遅延結果・切替先操作・元Session復帰を検査してください');
  assert.ok(main.includes('mediaSessionSwitchRaceSafe') && report.includes('mediaSessionSwitchRaceSafe'),
    'Session切替中のメディア結果隔離をGUI受入れgateと要約へ接続してください');
});
