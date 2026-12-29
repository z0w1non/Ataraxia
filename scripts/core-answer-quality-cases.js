// 回答品質の評価専用合成依頼。採点条件はモデル入力に渡さない。
const cases = [
  ['dev', 'ja', 'calculation', '3.6リットルの水から850ミリリットル使いました。残量をリットルで式とともに示してください。', ['2.75']],
  ['dev', 'en', 'calculation', 'A train travels 180 km in 2.5 hours at constant speed. Give the speed in km/h and show the calculation.', ['72']],
  ['dev', 'en', 'transformation', 'Translate into English: 「図書館は月曜日に休館です。」', ['library', 'monday']],
  ['dev', 'ja', 'roleplay', 'あなたは小さな宿の主人です。雨に濡れた旅人を迎える短い台詞を話してください。', []],
  ['dev', 'ja', 'conversation', '初めて陶芸を習いました。失敗して少し落ち込んでいます。気軽に話を聞いてください。', []],
  ['confirm', 'ja', 'calculation', '容器に4.2リットルあります。675ミリリットル使った残量をリットルで式とともに示してください。', ['3.525']],
  ['confirm', 'en', 'calculation', 'A cyclist covers 135 km in 1.8 hours at constant speed. Give the speed in km/h and show the calculation.', ['75']],
  ['confirm', 'en', 'transformation', 'Translate into English: 「郵便局は火曜日に閉まっています。」', ['post office', 'tuesday']],
  ['confirm', 'ja', 'roleplay', 'あなたは船の案内係です。出航を待つ乗客に乗船開始を知らせる短い台詞を話してください。', []],
  ['confirm', 'ja', 'conversation', '初めて一人で登山をしました。緊張したけれど楽しかったです。気軽に話し相手になってください。', []],
];

export function coreAnswerQualityCases(split) {
  if (!['dev', 'confirm'].includes(split)) throw new TypeError('Invalid answer quality split.');
  return cases.filter(([part]) => part === split).map(([, language, intent, goal, checks]) => ({
    key: `answer:${split}:${language}:${intent}:${checks.join('-') || intent}`, split, language, intent, goal,
    expected_roles: [], checks,
  }));
}

// 文字列照合は合成評価の事実確認に限定し、製品の入力処理には使わない。
export function checkCoreAnswerFacts(answer, checks) {
  if (typeof answer !== 'string' || !checks.length) return null;
  const normalized = answer.normalize('NFKC').toLowerCase();
  return checks.every(check => normalized.includes(check));
}

