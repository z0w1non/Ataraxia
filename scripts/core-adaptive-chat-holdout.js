// 直接回答の入力経路変更後に使用する未使用の合成評価依頼。
export const adaptiveChatHoldout = [
  { key: 'c01', language: 'ja', intent: 'conversation', expected_roles: [], goal: '初めて陶芸教室に参加しました。作品がうまく作れず少しへこんでいます。気軽に話を聞いてください。' },
  { key: 'c02', language: 'en', intent: 'direct', expected_roles: [], goal: 'A cyclist travels 48 kilometers in 3 hours at a constant speed. What is the speed? Show the calculation.' },
  { key: 'c03', language: 'ja', intent: 'roleplay', expected_roles: [], goal: 'あなたは夜行列車の車掌です。眠そうな乗客に、降車駅の到着前に知らせる短い台詞を話してください。' },
  { key: 'c04', language: 'en', intent: 'review', expected_roles: ['reviewer'], goal: 'Review this instruction for ambiguity and quote the unclear wording: "Give the report to Sam when they finish the checks." Leave it unchanged.' },
  { key: 'c05', language: 'ja', intent: 'plan_impact', expected_roles: ['planner', 'impact_reviewer'], goal: '地域の料理教室で紙の予約表をオンライン予約へ移す段階的な計画を作り、各段階の受講者と運営者への影響を別々に評価してください。' },
  { key: 'c06', language: 'en', intent: 'mixed', expected_roles: ['reviewer'], goal: 'Congratulate a new museum guide in one warm sentence. Then review this notice for unclear timing: "Return the badges after the tour." Do not rewrite the notice.' },
].map(item => ({ ...item, split: 'held_out', key: 'adaptive:' + item.key }));
