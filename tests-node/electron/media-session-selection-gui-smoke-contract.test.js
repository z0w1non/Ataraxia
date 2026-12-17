import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('専門的なメディア操作は初期折りたたみDisclosureにまとめる', async () => {
  const html = await readFile(path.join(repositoryRoot, 'src', 'electron', 'index.html'), 'utf8');
  const disclosure = html.match(/<details id="media-tools-details"[^>]*>([\s\S]*?)<\/details>/u)?.[1] ?? '';
  assert.match(html, /<details id="media-tools-details" class="composer-secondary-tools ui-disclosure">\s*<summary class="ui-disclosure-trigger">メディア処理<\/summary>/u);
  assert.ok(disclosure.includes('id="media-tools"') && !/\bopen(?:\s|>)/u.test(html.match(/<details id="media-tools-details"[^>]*>/u)?.[0] ?? ''));
  assert.ok(disclosure.includes('id="media-caption-run"') && disclosure.includes('id="media-transcription-run"')
    && disclosure.includes('id="media-microphone-start"'), '関連する画像・音声・録音操作を同じ段階的開示へまとめてください');
});

test('補助情報源は独立した初期折りたたみDisclosureにまとめGUI smokeから開く', async () => {
  const html = await readFile(path.join(repositoryRoot, 'src', 'electron', 'index.html'), 'utf8');
  const disclosure = html.match(/<details id="reference-tools-details"[^>]*>([\s\S]*?)<\/details>/u)?.[1] ?? '';
  assert.match(html, /<details id="reference-tools-details" class="composer-secondary-tools ui-disclosure">\s*<summary class="ui-disclosure-trigger">参考情報<\/summary>/u);
  assert.ok(disclosure.includes('id="web-search-open"') && disclosure.includes('id="personal-memory-insert"'));
  assert.ok(!/\bopen(?:\s|>)/u.test(html.match(/<details id="reference-tools-details"[^>]*>/u)?.[0] ?? ''));
  const css = await readFile(path.join(repositoryRoot, 'src', 'electron', 'styles.css'), 'utf8');
  assert.match(css, /\.composer-secondary-tools\[open\]\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(min\(100%,\s*12rem\),\s*1fr\)\)/su);
  assert.match(css, /\.composer-secondary-tools\s*>\s*summary\.ui-disclosure-trigger\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/su);
  assert.match(css, /\.composer-secondary-tools\s*>\s*fieldset\.ui-group\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/su);
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const webSmoke = await readFile(path.join(repositoryRoot, 'src', 'electron', 'gui-smoke-web-research.js'), 'utf8');
  assert.match(main, /inspectWebResearch\.toString\(\)/u);
  const memoryInsertOperation = main.indexOf("const memoryInsertButton = document.querySelector('#personal-memory-insert')");
  const memorySmokeStart = main.lastIndexOf('executeJavaScript(`', memoryInsertOperation);
  const memorySmoke = main.slice(memorySmokeStart, memoryInsertOperation + 100);
  const disclosureClick = "referenceToolsDetails.querySelector(':scope > summary')?.click()";
  assert.ok(webSmoke.includes(disclosureClick) && webSmoke.indexOf(disclosureClick) < webSmoke.indexOf("querySelector('#web-search-open')"));
  assert.ok(memorySmoke.includes(disclosureClick) && memorySmoke.indexOf(disclosureClick) < memorySmoke.indexOf("querySelector('#personal-memory-insert')"));
});

test('GUI smokeはmedia操作より前に対象Sessionの選択状態を待つ', async () => {
  const source = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const mediaSmoke = await readFile(path.join(repositoryRoot, 'src', 'electron', 'gui-smoke-media.js'), 'utf8');
  assert.match(source, /inspectMediaTools\.toString\(\)/u);
  assert.ok(mediaSmoke.length > 0 && source.includes('const expandedComposerEscapeOpen ='));
  const mediaClickIndex = mediaSmoke.indexOf('captionButton.click()');
  assert.ok(mediaSmoke.includes("const mediaDisclosure = document.querySelector('#media-tools-details')")
    && mediaSmoke.indexOf("mediaDisclosure.querySelector(':scope > summary')?.click()") >= 0
    && mediaSmoke.indexOf("mediaDisclosure.querySelector(':scope > summary')?.click()") < mediaClickIndex,
    '頻度の低いメディア操作はDisclosure内に置き、smokeでは明示的に開いてから操作してください');
  assert.ok(mediaClickIndex > 0 && mediaSmoke.indexOf('const active = await waitFor') < mediaClickIndex);
  assert.ok(mediaSmoke.indexOf('sessionId') >= 0
    && mediaSmoke.indexOf('sessionId') < mediaClickIndex
    && mediaSmoke.indexOf("getAttribute('aria-pressed') === 'true'") >= 0
    && mediaSmoke.indexOf("getAttribute('aria-pressed') === 'true'") < mediaClickIndex
    && mediaSmoke.indexOf('!composer.disabled') >= 0
    && mediaSmoke.indexOf('!composer.disabled') < mediaClickIndex
    && mediaSmoke.indexOf("const mediaTools = document.querySelector('#media-tools')") >= 0
    && mediaSmoke.indexOf('!mediaTools.disabled') >= 0
    && mediaSmoke.indexOf('!mediaTools.disabled') < mediaClickIndex
    && mediaSmoke.indexOf("const captionButton = document.querySelector('#media-caption-run')") >= 0
    && mediaSmoke.indexOf('!captionButton.disabled') >= 0
    && mediaSmoke.indexOf('!captionButton.disabled') < mediaClickIndex,
    'Composerの有効化だけでなく対象Session行のaria-pressed更新後にmedia操作を始める必要があります');
  assert.match(mediaSmoke, /const imageStatus = document\.querySelector\('#media-tool-status'\)\.textContent/u,
    '画像操作失敗時にRendererが提示した状態をsmoke診断へ保存してください');
  assert.match(mediaSmoke, /const selectedSessionRecord = \(await window\.ataraxia\.sessions\.list\(smokeName\)\)[\s\S]{0,180}sessionId/u,
    'Session selection UIとMedia operationの対象が一致するタイトルをStoreから確認してください');
  assert.match(mediaSmoke, /#selected-session[\s\S]{0,180}selectedSessionRecord\.title/u,
    'aria-pressedだけでなく選択完了statusが対象Sessionへ切り替わるまで待ってください');
  assert.match(mediaSmoke, /let activeStableSamples = 0;[\s\S]*?activeStableSamples >= 4/u,
    '選択切替の非同期反映が落ち着いた状態を連続観測してからmedia操作を始めてください');
});

test('GUI smokeは画像結果の値と挿入操作が同時に有効になるまで待つ', async () => {
  const source = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const mediaSmoke = await readFile(path.join(repositoryRoot, 'src', 'electron', 'gui-smoke-media.js'), 'utf8');
  assert.match(mediaSmoke, /const imageShown = await waitFor\(\(\) => \{[\s\S]*?media-tool-result[\s\S]*?media-tool-insert[\s\S]*?\.disabled[\s\S]*?確認・編集/u,
    '画像caption値だけでなく編集状態と明示挿入buttonの有効化を待ってください');
  assert.match(mediaSmoke, /const audioShown = await waitFor\(\(\) => \{[\s\S]*?media-tool-result[\s\S]*?media-tool-insert[\s\S]*?\.disabled/u,
    '音声結果も値表示と挿入操作の有効化が揃ってから評価してください');
  assert.match(source, /mediaToolsDiagnostics: mediaToolsGuiResult/u,
    'mediaの表示値・status・編集可否を失敗診断に含めてください');
});

test('マイクのGUIスモークは合成RendererではなくChromium取得音声からWAVを作る', async () => {
  const source = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const mediaSmoke = await readFile(path.join(repositoryRoot, 'src', 'electron', 'gui-smoke-media.js'), 'utf8');
  assert.doesNotMatch(mediaSmoke, /defineProperty\(navigator, 'mediaDevices'|window\.AudioContext\s*=/u,
    'getUserMediaとAudioContextをGUIスモーク用fakeで置き換えず、Chromiumの実API経路を通してください');
  assert.match(source, /mediaToolsGuiResult\.chromiumWaveValidated = guiSmokeChromiumWaveValidated/u,
    '実取得したWAVの判定結果をGUI受け入れ条件へ含めてください');
  assert.match(source, /registerMainFrameMicrophonePermissionHandlers/u,
    'Electron permission request/checkの両方を安全な共通登録で設定してください');
});
