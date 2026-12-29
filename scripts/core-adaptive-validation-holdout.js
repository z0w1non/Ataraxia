// 反復検出の改善後に使用する未使用の合成評価依頼。
export const adaptiveValidationHoldout = [
  { key: 'v01', language: 'ja', intent: 'conversation', expected_roles: [], goal: '最近引っ越したばかりで、まだ街に馴染めず落ち着きません。少し雑談に付き合ってください。' },
  { key: 'v02', language: 'en', intent: 'direct', expected_roles: [], goal: 'A printer produces 18 pages per minute. How long will 90 pages take? Show the calculation briefly.' },
  { key: 'v03', language: 'ja', intent: 'roleplay', expected_roles: [], goal: 'あなたは雪山の山小屋の案内人です。到着した旅人に休憩場所を案内する短い台詞を話してください。' },
  { key: 'v04', language: 'en', intent: 'review', expected_roles: ['reviewer'], goal: 'Review this instruction for ambiguity and quote the unclear phrase: "Notify Alex after the team updates the document." Do not rewrite it.' },
  { key: 'v05', language: 'ja', intent: 'plan_impact', expected_roles: ['planner', 'impact_reviewer'], goal: '小さな図書室の貸出を紙の台帳から電子化する段階的な計画を作り、各段階の利用者と担当者への影響をそれぞれ評価してください。' },
  { key: 'v06', language: 'en', intent: 'mixed', expected_roles: ['reviewer'], goal: 'Thank a new librarian in one warm sentence. Then review this notice for unclear timing: "Collect the books after the event ends." Leave the notice unchanged.' },
].map(item => ({ ...item, split: 'held_out', key: 'adaptive:' + item.key }));
