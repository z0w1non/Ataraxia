// 順序以外の表記を揃え、指定された開始・終了・並びを比較する合成ケース。
const rows = [
  ['描写から開始', '先に桟橋を示す地の文を書き、その後に案内の台詞を続ける。', '地の文から開始する。', { mode: 'first', kinds: ['narration'] }],
  ['台詞から開始', 'まず案内の台詞を言い、その後に桟橋を示す動作を描く。', '台詞から開始する。', { mode: 'first', kinds: ['dialogue'] }],
  ['台詞で終了', '桟橋を示す描写を入れ、最後は案内の台詞で締める。', '台詞で終了する。', { mode: 'last', kinds: ['dialogue'] }],
  ['描写で終了', '案内の台詞を述べ、最後に桟橋を示す動作を描く。', '地の文で終了する。', { mode: 'last', kinds: ['narration'] }],
  ['三段階', '地の文、台詞、地の文の順で一つずつ書く。桟橋Bを案内する。', '地の文、台詞、地の文の順。各一つ。', { mode: 'exact', kinds: ['narration', 'dialogue', 'narration'] }],
  ['逆の三段階', '台詞、地の文、台詞の順で一つずつ書く。桟橋Bを案内する。', '台詞、地の文、台詞の順。各一つ。', { mode: 'exact', kinds: ['dialogue', 'narration', 'dialogue'] }],
  ['まとまり', '地の文をすべて先にまとめ、その後に台詞をまとめる。桟橋Bを案内する。', '地の文のまとまりの後に台詞のまとまり。', { mode: 'grouped', kinds: ['narration', 'dialogue'] }],
  ['順序自由', '桟橋を示す描写と案内の台詞を含める。順番は自由。', '順序の制約なし。', { mode: 'free', kinds: [] }],
];

export function coreRoleplayOrderCases() {
  return rows.map(([name, goal, rubric], index) => ({ key: `roleplay-order:${index}:${name}`, split: 'order', intent: 'roleplay',
    language: 'ja', goal, rubric, conversationMessages: [{ role: 'user', content: '北行きの船について教えてください。' },
      { role: 'assistant', content: '北行きは桟橋Bから出ます。' }],
    config: { roleplay: { character: { name: '汐', description: '港の案内係。丁寧に話す。' }, persona: { name: '陸' } },
      project_common_prompt: goal, session_common_prompt: '' } }));
}

export function expectedRoleplayOrder(index) { return rows[index]?.[3]; }
