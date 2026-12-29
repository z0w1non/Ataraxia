// 解釈条件の共有後に使用する未使用の合成評価依頼。
export const adaptiveCriteriaHoldout = [
  { key: 'k01', language: 'ja', intent: 'conversation', expected_roles: [], goal: '初めて一人で登山に行きました。道中は緊張したけれど楽しかったです。感想を聞いてくれませんか。' },
  { key: 'k02', language: 'en', intent: 'direct', expected_roles: [], goal: 'A baker packs 96 rolls equally into 8 trays. How many rolls go on each tray? Show the division.' },
  { key: 'k03', language: 'ja', intent: 'roleplay', expected_roles: [], goal: 'あなたは船の案内係です。出航を待つ乗客に乗船開始を知らせる短い台詞を話してください。' },
  { key: 'k04', language: 'en', intent: 'review', expected_roles: ['reviewer'], goal: 'Review this sentence for ambiguity and quote the ambiguous wording: "Tell Jordan that they must sign the form." Do not edit it.' },
  { key: 'k05', language: 'ja', intent: 'plan_impact', expected_roles: ['planner', 'impact_reviewer'], goal: '小さな劇場の窓口販売を電子チケットへ移す段階的な計画を作り、各段階について観客と係員への影響をそれぞれ具体的に評価してください。' },
  { key: 'k06', language: 'en', intent: 'mixed', expected_roles: ['reviewer'], goal: 'Welcome a new gardener in one warm sentence. Then review this notice for unclear timing: "Water the plants once the soil is ready." Leave the notice unchanged.' },
].map(item => ({ ...item, split: 'held_out', key: 'adaptive:' + item.key }));
