import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');

test('READMEのブランド画像参照は既存アセットに結び付き、変更時に検証される', async () => {
  const [readme, englishReadme] = await Promise.all([read('README.md'), read('docs/README/en/README.md')]);
  assert.match(readme, /assets\/branding\/ataraxia-greek-key-visual\.png/u);
  assert.match(englishReadme, /\.\.\/\.\.\/\.\.\/assets\/splash\/ataraxia-project-cover\.png/u);
  await Promise.all([
    access(new URL('../../assets/branding/ataraxia-greek-key-visual.png', import.meta.url)),
    access(new URL('../../assets/splash/ataraxia-project-cover.png', import.meta.url)),
  ]);
});

test('仕様書はワークフローとロール結果の受け入れ済み動作を定義する', async () => {
  const [requirements, specification] = await Promise.all([
    read('docs/REQUIREMENTS.md'), read('docs/SPECIFICATION.md'),
  ]);
  assert.match(requirements, /\| REQ-012 \| 必須 \| 受け入れ済み \|[\s\S]*?各ロールの結果/u);
  assert.match(requirements, /\| REQ-013 \| 必須 \| 受け入れ済み \|[\s\S]*?最終回答/u);
  assert.match(specification, /\| ロール結果 \|/u);
  assert.match(specification, /role_text/u);
  assert.match(specification, /response_text/u);
  assert.match(specification, /報告者の本文には最終回答/u);
});

test('設計方針はアイコンと文字ラベルの使い分けを定義する', async () => {
  const design = await read('docs/DESIGN_PRINCIPLES.md');
  assert.match(design, /### POL-012 アイコンと文字ラベルを使い分ける/u);
  assert.match(design, /意味が直ちに判別/u);
  assert.match(design, /破壊的操作/u);
  assert.match(design, /AutomationProperties/u);
  assert.match(design, /assets\/ui-icons\//u);
});

test('設計方針はGUI操作の最終状態までヘッドレスで検証する', async () => {
  const [design, instructions, validation] = await Promise.all([
    read('docs/DESIGN_PRINCIPLES.md'), read('AGENTS.md'), read('docs/GUI_HEADLESS_VALIDATION_PLAN.md'),
  ]);
  assert.match(design, /### POL-013 GUI変更は操作から結果まで検証する/u);
  assert.match(design, /最終状態まで検証/u);
  assert.match(design, /未検証経路を記録/u);
  assert.match(instructions, /単体テストはヘッドレスで実行する/u);
  assert.match(instructions, /正しいWPF名前スコープから取得され実コントロールを操作するテスト/u);
  assert.match(validation, /presentation/u);
  assert.match(validation, /未解決の検証漏れ/u);
});

test('GUI不具合方針は検出漏れを共通部品のテストまで閉じる', async () => {
  const [design, instructions, validation] = await Promise.all([
    read('docs/DESIGN_PRINCIPLES.md'), read('AGENTS.md'), read('docs/GUI_HEADLESS_VALIDATION_PLAN.md'),
  ]);
  assert.match(design, /POL-014 GUI不具合は検出漏れまで閉じる/u);
  assert.match(design, /同じ操作経路/u);
  assert.match(design, /共有コントロール/u);
  assert.match(instructions, /POL-014に従い/u);
  assert.match(validation, /既知の未検証項目は受け入れを停止する/u);
});

test('開発知見は安定IDと根拠・設計・検証を持つ表で管理する', async () => {
  const knowledge = await read('docs/ENGINEERING_KNOWLEDGE.md');
  assert.match(knowledge, /\| ID \| 分類 \| 知見・観察 \| 適用条件・根拠 \| 設計への反映 \| 検証方法 \| 関連箇所 \|/u);
  const ids = [...knowledge.matchAll(/^\| (KNW-\d{3}) \|/gmu)].map((match) => match[1]);
  assert.ok(ids.length > 0);
  assert.equal(new Set(ids).size, ids.length);
});

test('類似製品調査は判断理由と出典の不確実性を記録する', async () => {
  const research = await read('docs/LOCAL_AGENT_FRONTEND_RESEARCH_NON_ST.md');
  assert.match(research, /調査結果と採否の記録方針/u);
  assert.match(research, /採用・保留・不採用の判断/u);
  assert.match(research, /公式資料で確認できない場合/u);
});
