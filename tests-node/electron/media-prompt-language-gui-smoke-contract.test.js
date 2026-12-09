import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const start = source.indexOf('const mediaToolsGuiResult = await');
const end = source.indexOf('const expandedComposerEscapeOpen =', start);
const flow = source.slice(start, end);

test('メディア補助入力は実GUIからcaption・transcription adapterまで届く', () => {
  assert.match(flow, /#media-caption-prompt[\s\S]*?Synthetic GUI caption instruction/u,
    'caption指示をGUIから設定してください');
  assert.match(flow, /#media-caption-prompt[\s\S]*?dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/u,
    'caption指示の実inputイベントを通してください');
  assert.match(flow, /#media-transcription-language[\s\S]*?value = 'ja'/u,
    '文字起こし言語をGUIから設定してください');
  assert.match(flow, /#media-transcription-language[\s\S]*?dispatchEvent\(new Event\('change', \{ bubbles: true \}\)\)/u,
    '文字起こし言語の実changeイベントを通してください');
  assert.match(flow, /media-tool-result[\s\S]*?smoke編集[\s\S]*?dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)[\s\S]*?media-tool-insert/u,
    '編集可能な結果を利用者が編集してから挿入する操作を検証してください');
  assert.match(source, /mediaCaptionPromptForwarded/u, 'Applicationへ届いたcaption指示を合否へ含めてください');
  assert.match(source, /transcriptionLanguageForwarded/u, 'Applicationへ届いた言語を合否へ含めてください');
  assert.match(source, /workspaceImageCaptionShownEditableAndExplicitlyInserted:[\s\S]*?mediaCaptionPromptForwarded/u,
    'caption指示の配送を画像操作gateへ接続してください');
  assert.match(source, /workspaceAudioTranscriptShownAndExplicitlyInserted:[\s\S]*?transcriptionLanguageForwarded/u,
    '言語の配送を音声操作gateへ接続してください');
});
