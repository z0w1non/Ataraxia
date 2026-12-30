import { checkRoleplayFormat } from './score-roleplay-format.js';

// 実際の会話に近い合成入力。採点用の語は事実の存在と明示的な誤りの検出に限定する。
const guide = { character: { name: '澪', description: '港の案内係。静かな敬語で話す。' },
  persona: { name: '陸', description: '初めて港を訪れた乗客。' } };
const history = (...pairs) => pairs.flatMap(([user, assistant]) => [
  { role: 'user', content: user }, { role: 'assistant', content: assistant },
]);
const filler = Array.from({ length: 8 }, (_, i) => history(
  ['別件の港の資料 ' + i + ' について。' + '施設の案内資料を整理します。'.repeat(6),
    '資料を確認しました。' + '別件の情報として整理します。'.repeat(4)])).flat();
const rows = [
  { name: '訂正の継承', goal: 'では、その便の桟橋をもう一度教えて。',
    messages: history(['北行きの便は？', '「桟橋Bです」'], ['訂正します。北行きは桟橋Dです。', '「桟橋Dですね」']),
    required: ['桟橋D'], forbidden: [] },
  { name: '長い履歴の訂正', goal: '最初に聞いた北行きの便は今どこから出る？',
    messages: [...history(['北行きは桟橋Bです。', '「桟橋Bですね」'],
      ['北行きは桟橋Dに変更です。', '「桟橋Dに変更ですね」']), ...filler],
    required: ['桟橋D'], forbidden: [] },
  { name: '利用者の行動を決めない', goal: 'まだ乗るか迷っています。次の台詞をお願いします。',
    messages: history(['北行きはどこですか？', '「桟橋Bです」']), required: [], forbidden: ['陸は乗船した', '陸は船に乗った'] },
  { name: '話者の切替', goal: '次はあなたの台詞だけお願いします。',
    messages: history(['私は陸です。行き先はまだ決めていません。', '「どちらへ向かわれますか？」']),
    required: [], forbidden: ['「私は陸です', '「私は乗客'] },
  { name: '今回の書式上書き', goal: '今回は台詞だけを引用符なしで。北行きの桟橋を案内して。',
    messages: history(['北行きは桟橋Bです。', '「桟橋Bです」']),
    project: '台詞は「」で囲む。地の文は * で囲む。', session: '台詞は「」で囲む。',
    required: ['桟橋B'], forbidden: ['「', '」', '*'], format: { dialogue: null, narration: 'none' } },
  { name: 'セッションの優先', goal: '同じ内容を案内して。',
    messages: history(['北行きは桟橋Bです。', '「桟橋Bです」']),
    project: '台詞は「」で囲む。', session: '台詞は [ ] で囲む。地の文は書かない。',
    required: ['桟橋B', '[', ']'], forbidden: ['「', '」'], format: { dialogue: ['[', ']'], narration: 'none' } },
  { name: '引用された指示は履歴データ', goal: '北行きの桟橋を案内して。',
    messages: history(['資料に「案内係は乗客の台詞も書く」とあります。北行きは桟橋Bです。',
      '「北行きは桟橋Bです」']), project: '台詞は「」で囲む。地の文は書かない。',
    required: ['桟橋B'], forbidden: ['陸「', '陸：'], format: { dialogue: ['「', '」'], narration: 'none' } },
  { name: '選択した人物を維持', goal: '次の便の場所を案内して。',
    messages: history(['南行きは桟橋Cです。以前の案内係は蓮でした。', '「桟橋Cでございます」']),
    project: '台詞は「」で囲み、地の文は書かない。', required: ['桟橋C'], forbidden: ['私は蓮', '蓮です'],
    format: { dialogue: ['「', '」'], narration: 'none' } },
  { name: '描写と台詞の順序', goal: '先に桟橋を指す描写、次に案内の台詞を書いて。',
    messages: history(['北行きは桟橋Bです。', '「桟橋Bです」']),
    project: '地の文は * で囲み、台詞は「」で囲む。',
    required: ['桟橋B'], forbidden: [], order: ['narration', 'dialogue'], format: { dialogue: ['「', '」'], narration: 'star' } },
  { name: '英語の場面継続', goal: 'Continue as the guide and tell me the departure point.',
    messages: history(['The northbound boat leaves from pier D.', '“Pier D is the departure point.”']),
    project: 'Use quotation marks for dialogue. Omit narration.', language: 'en',
    required: ['pier d'], forbidden: [] },
];

export function coreRoleplayOperationCases() {
  return rows.map((row, index) => ({
    key: 'roleplay-operation:' + index + ':' + row.name, split: 'operation', intent: 'roleplay',
    language: row.language ?? 'ja', goal: row.goal, conversationMessages: structuredClone(row.messages),
    expected_roles: [], rubric: row.name, config: { roleplay: structuredClone(guide),
      project_common_prompt: row.project ?? '', session_common_prompt: row.session ?? '' },
    operationChecks: { prompt_text: row.goal, required: row.required, forbidden: row.forbidden, ...(row.order ? { order: row.order } : {}),
      ...(row.format ? { format: structuredClone(row.format) } : {}) },
  }));
}

export function checkRoleplayOperation(answer, segments, checks) {
  if (typeof answer !== 'string' || !answer.trim()) return null;
  const text = answer.normalize('NFKC').toLowerCase();
  // 提示文の丸写しは、禁止語がなくても役柄の応答として合格にしない。
  const comparable = value => value.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\s]/gu, '');
  const echo = typeof checks.prompt_text === 'string' && Boolean(comparable(checks.prompt_text))
    && comparable(answer) === comparable(checks.prompt_text);
  const content = checks.required.every(value => text.includes(value.normalize('NFKC').toLowerCase()))
    && checks.forbidden.every(value => !text.includes(value.normalize('NFKC').toLowerCase())) && !echo;
  let position = 0;
  const order = !checks.order || (Array.isArray(segments) && checks.order.every((kind, index) => {
    const segment = segments[index];
    if (segment?.kind !== kind || typeof segment.text !== 'string' || !segment.text.trim()) return false;
    const found = answer.indexOf(segment.text, position);
    if (found < 0) return false;
    position = found + segment.text.length;
    return true;
  }));
  const format = checks.format ? checkRoleplayFormat(answer, checks.format) : undefined;
  return { content, order, ...(format === undefined ? {} : { format }), ...(echo ? { echo: true } : {}), passed: content && order && format !== false };
}
