import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createLocaleTextTranslator } from '../../src/electron/ui-localization.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const literalMessages = [
  '検出した問題: UTF-8文字コードを読み取れません。',
  '検出した問題: JSON構文が不完全または不正です。',
  '版名が重複しているか、入力または履歴が上限を超えています。保存内容は変更されていません。',
  'プロンプト履歴を保存できませんでした。保存先を確認してください。',
  '対象の回答が変更されました。会話を読み直してから再度実行してください。',
  '改訂候補を生成できませんでした。ローカルモデル接続と入力内容を確認してください。',
  'コピー可能なコードブロックがありません。',
  '読み上げ本文が上限の32,768文字を超えています。',
  '読み上げを利用できません。',
  '選択中会話の表示対象となる完了ターンを初期文脈に使います。会話は保存されません。',
  'コマンド許可規則が変わったため、承認を選び直して保存してください。',
  '選択したコマンドだけをこのセッションで実行できます。',
  '現在、許可されたコマンドはありません。',
  'Embeddingモデル未選択',
  '音声認識モデル未選択',
  '取り込むプリセットがありませんでした。選択中のプリセットと生成設定は変更していません。',
  '接続しましたが、設定したModel IDは一覧にありません。',
  '接続を確認できませんでした。ローカルAPI、Tokenizer、Embeddingの設定と起動状態を確認してください。',
  '確認中に保存先が変更されました。もう一度ファイルを選択してください。',
  'JSONまたはプロンプト内容を確認してください。設定は保存されていません。',
  '確認中にプロジェクト設定が変更されました。取込をやり直してください。',
  '確認中にカタログが変更されました。閉じてからもう一度開いてください。',
  'JSON、項目、文字数を確認してください。保存データは変更されていません。',
  'JSON、プロフィールID、各項目の文字数を確認してください。カタログは変更されていません。',
  '同じIDのプロフィールがあります。重複項目を除いてください。カタログは変更されていません。',
  'JSON、プロフィール内容、ID、文字数を確認してください。カタログは変更されていません。',
  'SillyTavernカードを読み込めませんでした。JSON/PNG、UTF-8、サイズとカード形式を確認してください。',
  'Open WebUI Skillsを読み込めませんでした。JSON、root SKILL.md、サイズ上限を確認してください。',
  '画像captionを作成できませんでした。形式、10 MiB上限、画像対応のloopbackモデルを確認してください。',
  '音声を文字起こしできませんでした。形式、10 MiB上限、ローカルKoboldCppを確認してください。',
];
const formattedMessages = [
  '保存先: プロジェクト「{0}」',
  '保存先: セッション「{0}」',
  'コードブロックを{0}件コピーしました。',
  '合成リリースの資産選択・検証・配置経路を確認しました。実ファイルは取得していません（{0}）。',
  '{0} の {1} をSHA-256検証後に配置しました（{2}）。',
  'モデルプリセット {0} 件を取り込みました。選択中のプリセットと生成設定は変更していません。',
  '未対応・無効項目: {0}',
  '作業プロフィールを{0}件取り込みました。セッションで選択するまで適用されません。',
];

test('Rendererの動的status・説明をlocaleで描画し、書式付き表示の引数を維持する', async () => {
  const [renderer, japaneseText, englishText, staticEnglishText] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'ja.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'en.json'), 'utf8'),
    readFile(path.join(repositoryRoot, 'locales', 'electron-ui-static-en.json'), 'utf8'),
  ]);
  const parseLocale = (text) => JSON.parse(text.replace(/^\uFEFF/u, ''));
  const translate = createLocaleTextTranslator(parseLocale(japaneseText), parseLocale(englishText), parseLocale(staticEnglishText));
  for (const message of literalMessages) {
    assert.ok(renderer.includes(`translate('${message}')`), `Renderer status must call translate(): ${message}`);
    assert.notEqual(translate(message), message, `English copy is missing: ${message}`);
  }
  for (const key of ['gui_connection_profile_added_you_can_enable_it_from_the_selection_list', 'gui_connection_profile_saved',
    'gui_kobold_install_simulated', 'gui_kobold_build_selected']) {
    assert.ok(renderer.includes(`formatUiTranslation(localeData.targetLocale, '${key}'`), `Renderer status must use ${key}`);
    assert.ok(parseLocale(japaneseText)[key] && parseLocale(englishText)[key], `Missing localized status: ${key}`);
  }
  for (const message of formattedMessages) {
    assert.notEqual(translate(message), message, `English formatted copy is missing: ${message}`);
  }
  for (const marker of [
    'formatUi`保存先: プロジェクト「${target}」`',
    'formatUi`保存先: セッション「${target.sessionTitle}」`',
    'formatUi`コードブロックを${result.block_count}件コピーしました。`',
    'formatUi`${installation.releaseTag} の ${installation.assetName} をSHA-256検証後に配置しました（${installation.sha256}）。`',
    'formatUi`モデルプリセット ${outcome.imported_count} 件を取り込みました。選択中のプリセットと生成設定は変更していません。`',
    'formatUi`未対応・無効項目: ${preview.ignored_entries.map',
    'formatUi`作業プロフィールを${saved.imported_count}件取り込みました。セッションで選択するまで適用されません。`',
  ]) assert.ok(renderer.includes(marker), `Formatted display must use formatUi: ${marker}`);
});
