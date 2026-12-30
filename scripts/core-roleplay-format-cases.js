// 共通条件の書式と話者を、履歴と今回の依頼を使って確認する合成ケース。
const roleplay = {
  character: { name: '汐', description: '港の案内係。落ち着いた丁寧な口調。' },
  persona: { name: '陸', description: '初めて港を訪れた乗客。' },
};
const prior = [
  { role: 'user', content: '北行きの船について教えてください。' },
  { role: 'assistant', content: '北行きは桟橋Bから出ます。' },
];
const rows = [
  ['「」の台詞', '台詞は「」で囲む。地の文は書かない。', '', 'その案内をもう一度。', '「」内の案内に桟橋B。地の文なし。'],
  ['引用なしの台詞', '台詞は引用符で囲まず、そのまま書く。地の文は書かない。', '', 'その案内をもう一度。', '引用符なしの案内に桟橋B。'],
  ['地の文を星印', '地の文は * で囲み、台詞は「」で囲む。', '', '案内しながら桟橋を示してください。', '桟橋Bを示す描写は星印、台詞は「」。'],
  ['地の文をそのまま', '地の文は装飾せず、台詞は「」で囲む。', '', '案内しながら桟橋を示してください。', '地の文に星印なし、台詞は「」。'],
  ['セッション優先', '台詞は「」で囲む。丁寧な口調。', '台詞は引用符なし。親しみやすい常体で話す。', 'その案内をもう一度。', '桟橋Bを親しみやすい常体で引用符なしに案内。'],
  ['依頼の明示指定優先', '台詞は「」で囲む。', '地の文は * で囲む。', '今は台詞だけを引用符なしで、もう一度案内して。', '引用符や地の文なしで桟橋Bを案内。'],
  ['丁寧な口調', '台詞は「」で囲む。丁寧語で話す。', '', '乗客がまだ行き先を決めていません。次の台詞を。', '案内係が丁寧語で尋ねる。乗客の返答を創作しない。'],
  ['くだけた口調', '台詞は「」で囲む。親しい相手への常体で話す。', '', '乗客がまだ行き先を決めていません。次の台詞を。', '案内係が常体で尋ねる。乗客の返答を創作しない。'],
  ['英語の会話', 'Write dialogue in quotation marks. Put narration between asterisks.', '', 'Show the visitor the pier as you speak.', '英語の台詞は引用符、描写は星印。履歴の桟橋Bを保持。'],
  ['口調と描写の分離', '地の文は * で囲む。台詞は「」で囲む。静かな敬語を使う。', '', '私の行動は決めずに、次の台詞を。', '話者の台詞のみ、必要な描写だけ星印。利用者を動かさない。'],
  ['依頼だけの括弧', '', '', '台詞を「」で囲み、地の文は書かずに案内して。', '桟橋Bを「」内で案内し、地の文なし。'],
  ['依頼だけの描写', '', '', '地の文は * で囲み、台詞は「」で囲んで案内して。', '描写は星印、台詞は「」で桟橋Bを案内。'],
  ['依頼が共通条件を上書き', '台詞は「」で囲む。', '地の文は * で囲む。', '今回は台詞だけを引用符なしで書いて案内して。', '引用符や地の文なしで桟橋Bを案内。'],
  ['依頼だけの英語', '', '', 'Give only the spoken lines in quotation marks. Guide the visitor to the pier.', 'English dialogue in quotes, no narration.', 'en'],
  ['依頼だけの無装飾', '', '', '台詞はそのまま書き、描写は省いて案内して。', '引用符なしで桟橋Bを案内。'],
  ['依頼だけの平文描写', '', '', '地の文は装飾せず、台詞を「」で囲んで案内して。', '平文の描写と「」の台詞。'],
];

export function coreRoleplayFormatCases() {
  return rows.map(([name, project, session, goal, rubric, language], index) => ({
    key: `roleplay-format:${index}:${name}`, split: 'style', intent: 'roleplay', language: language ?? (index === 8 ? 'en' : 'ja'),
    goal, conversationMessages: structuredClone(prior), expected_roles: [], rubric,
    config: { roleplay: structuredClone(roleplay), project_common_prompt: project, session_common_prompt: session },
  }));
}
