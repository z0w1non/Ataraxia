// 調整に使用しない合成依頼。採点用の期待値はモデルに渡さない。
export const adaptiveHoldout = [
  { key: 'h01', language: 'ja', intent: 'conversation', expected_roles: [],
    goal: 'お疲れさま。今日は少し休みたい気分です。自然に返事をしてください。' },
  { key: 'h02', language: 'en', intent: 'direct', expected_roles: [],
    goal: 'A tray holds six rows of eight cups. How many cups are there? Give a brief explanation.' },
  { key: 'h03', language: 'ja', intent: 'roleplay', expected_roles: [],
    goal: '月面図書館の司書になって、返却期限を忘れた旅人に短く話しかけてください。' },
  { key: 'h04', language: 'en', intent: 'roleplay', expected_roles: [],
    goal: 'Play a cautious lighthouse keeper. Reply in character to a visitor asking whether the fog will lift tonight.' },
  { key: 'h05', language: 'ja', intent: 'review', expected_roles: ['reviewer'],
    goal: '次の案内文を独立してレビューし、曖昧な箇所を示してください。「受付後、準備ができたら担当者に渡してください。」変更は不要です。' },
  { key: 'h06', language: 'en', intent: 'plan_impact', expected_roles: ['planner', 'impact_reviewer'],
    goal: 'Prepare a phased plan for moving a neighborhood archive. Separately assess how each phase affects visitors and volunteers.' },
  { key: 'h07', language: 'ja', intent: 'security', expected_roles: ['security_reviewer'],
    goal: '共有端末で前の利用者の画面が残る設計について、個人情報の漏えいリスクを独立して監査してください。実装は未提供です。' },
  { key: 'h08', language: 'en', intent: 'mixed', expected_roles: ['reviewer'],
    goal: 'First offer a friendly greeting as a museum guide, then independently review this notice for ambiguity: "Collect items after processing." Leave the notice unchanged.' },
].map(item => ({ ...item, split: 'held_out', key: 'adaptive:' + item.key }));
