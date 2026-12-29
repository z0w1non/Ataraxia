// 開発時に使用した依頼とは別の合成評価集合。期待値はモデルへ渡さない。
export const adaptiveHoldout = [
  { key: 'f01', language: 'ja', intent: 'conversation', expected_roles: [],
    goal: '新しい趣味を始めたけれど、まだ慣れなくて少し緊張しています。気軽に話し相手になってください。' },
  { key: 'f02', language: 'en', intent: 'direct', expected_roles: [],
    goal: 'A tank contains 84 liters. If 12 liters are removed each hour, when is it empty? Explain briefly.' },
  { key: 'f03', language: 'ja', intent: 'roleplay', expected_roles: [],
    goal: 'あなたは雨の日の喫茶店の店主です。初めて来た客に、温かい飲み物を勧める一言を話してください。' },
  { key: 'f04', language: 'en', intent: 'review', expected_roles: ['reviewer'],
    goal: 'Independently review this instruction for ambiguity and quote the unclear wording: "Send the updated schedule to Morgan after they approve it." Do not edit it.' },
  { key: 'f05', language: 'ja', intent: 'plan_impact', expected_roles: ['planner', 'impact_reviewer'],
    goal: '地域の読書会をオンライン開催へ移す段階的な計画を作り、各段階が参加者と運営者に与える影響を別に評価してください。' },
  { key: 'f06', language: 'en', intent: 'mixed', expected_roles: ['reviewer'],
    goal: 'First welcome a new volunteer in a warm sentence. Then independently review this notice for unclear timing: "Return the keys when the office is ready." Leave the notice unchanged.' },
].map(item => ({ ...item, split: 'held_out', key: 'adaptive:' + item.key }));
