import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = async (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('セッション操作は文字ラベルのないPopoverコンテキストメニューとして行に重ねる', async () => {
  const [renderer, css] = await Promise.all([
    read('../../src/electron/project-ui.js'), read('../../src/electron/styles.css'),
  ]);
  assert.ok(/sessionActions\.setAttribute\('popover',\s*'auto'\)/u.test(renderer), 'セッション操作をPopoverにしてください');
  assert.ok(/sessionActionsSummary\.dataset\.icon\s*=\s*'more'/u.test(renderer), '操作メニューをアイコン化してください');
  assert.ok(/sessionActionsSummary\.dataset\.tooltip\s*=\s*translate\('その他の操作'\)/u.test(renderer), '操作アイコンに説明を付けてください');
  assert.doesNotMatch(renderer, /sessionActionsSummary\.textContent\s*=\s*translate\('その他の操作'\)/u);
  assert.ok(/\.project-context-menu\[popover\]:popover-open\s*\{[\s\S]{0,1200}position-area:/u.test(css), 'Project共通のPopoverをアンカー位置へ重ねてください');
  assert.ok(/\.project-context-menu\[popover\]:popover-open\s*\{[^}]*position:\s*fixed/u.test(css), 'Project共通のPopoverを通常レイアウトから分離してください');
  assert.ok(!/deleteProjectButton\.className\s*=\s*'danger'/u.test(renderer), '破壊色は確認ダイアログに限定してください');
});

test('操作結果と表示設定の保存結果は共通の画面上部Toastへ通知する', async () => {
  const [html, renderer, css] = await Promise.all([
    read('../../src/electron/index.html'), read('../../src/electron/project-ui.js'), read('../../src/electron/styles.css'),
  ]);
  assert.match(html, /id="operation-toast-container" class="operation-toast"/u);
  assert.match(html, /id="project-status"[^>]*role="status"/u);
  assert.doesNotMatch(html, /id="gui-display-status"|id="gui-theme-status"/u);
  assert.match(renderer, /guiDisplayStatus\s*=\s*projectStatus/u);
  assert.match(renderer, /guiThemeStatus\s*=\s*projectStatus/u);
  assert.ok(/\.operation-toast\s*\{[^}]*position:\s*fixed/su.test(css) && /\.operation-toast\s*\{[^}]*left:\s*50%/su.test(css), 'Toastを上部中央に固定してください');
});

test('Composerの補助操作は役割を説明し、空欄の依頼入力だけに案内文を出す', async () => {
  const html = await read('../../src/electron/index.html');
  assert.doesNotMatch(html, /<label for="conversation-request">依頼<\/label>/u);
  assert.match(html, /id="conversation-request"[^>]*placeholder="[^"]+"/u);
  assert.match(html, /id="prompt-inspection-enabled"[^>]*data-config-path="gui\.prompt_inspection"/u);
  assert.match(html, /id="compare-text-revision"[^>]*data-tooltip="[^"]+"/u);
  assert.match(html, /id="continue-reporter"[^>]*class="icon-button icon-button-standard-tone ui-button"[^>]*data-icon="continue-response"/u);
  assert.match(html, /id="emoji-picker-open"[^>]*data-icon="emoji-picker"/u);
});

test('表示設定の範囲入力とモデル選択行に領域と余白を定義し、補助表示を小さくする', async () => {
  const [html, css] = await Promise.all([
    read('../../src/electron/index.html'), read('../../src/electron/styles.css'),
  ]);
  assert.match(html, /class="display-setting-control"/u);
  assert.match(html, /class="model-settings-group|class="settings-group ui-group model-settings-group"/u);
  assert.match(html, /class="select-file-control"/u);
  assert.match(css, /\.display-setting-control\s*\{[^}]*display:\s*grid[^}]*gap:/u);
  assert.match(css, /\.select-file-control\s*\{[^}]*display:\s*grid[^}]*gap:/u);
  assert.match(css, /\.help-tooltip\s*\{[^}]*font-size:\s*0\.875rem/u);
  assert.ok(/\.icon-button\[data-icon\]::before\s*\{[^}]*background-color:\s*currentColor/u.test(css), '絵文字を含むアイコンをcurrentColorで描画してください');
});

test('選択Session表示にプロジェクト名を含め、プロジェクト既定プロフィールを説明する', async () => {
  const renderer = await read('../../src/electron/project-ui.js');
  assert.match(renderer, /selectedSessionStatus\.textContent\s*=\s*formatUi`\$\{projectName\} \/ \$\{session\.title\}`/u);
  assert.match(renderer, /projectProfileDescription\.textContent\s*=\s*translate\('[^']+'\)/u);
  assert.match(renderer, /projectProfileDialog\.append\(projectProfileTitle,\s*projectProfileDescription/u);
});
