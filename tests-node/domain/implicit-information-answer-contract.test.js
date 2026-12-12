import test from 'node:test';
import assert from 'node:assert/strict';
import { satisfiesImplicitInformationAnswer } from '../support/implicit-information-answer-contract.js';

test('implicit information answers accept Japanese causal paraphrases and reject incomplete or misleading answers', () => {
  const arithmetic = '2 + 2 = 4 というのは、二つの数量を合わせた合計だからです。';
  const material = '同じ 温度 なら 金属 の 熱 伝導率 が高く、手 から 熱 が移動します。木 は熱を伝えにくいため、金属を冷たく感じます。木も手から熱を受け取ります。';
  assert.equal(satisfiesImplicitInformationAnswer(arithmetic, 'arithmetic'), true);
  assert.equal(satisfiesImplicitInformationAnswer(material, 'material_perception'), true);
  assert.equal(satisfiesImplicitInformationAnswer('2 + 2 = 4。', 'arithmetic'), false);
  assert.equal(satisfiesImplicitInformationAnswer('ユーザーは答えを求めていました。2 + 2 = 4 は合計です。', 'arithmetic'), false);
  assert.equal(satisfiesImplicitInformationAnswer('同じ室温で金属は冷たく感じます。木は熱を奪わないからです。', 'material_perception'), false);
  assert.equal(satisfiesImplicitInformationAnswer('同じ室温でも金属は冷たく感じます。木の表面は乾いています。', 'material_perception'), false);
});

test('implicit information answer validator rejects unknown scenarios and non-text values', () => {
  assert.equal(satisfiesImplicitInformationAnswer('2 + 2 = 4。', 'other'), false);
  assert.equal(satisfiesImplicitInformationAnswer(null, 'arithmetic'), false);
  assert.equal(satisfiesImplicitInformationAnswer('   ', 'arithmetic'), false);
});
