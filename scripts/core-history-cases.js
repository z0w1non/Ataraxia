// 同じ現在の依頼でも、採用された会話履歴によって答えが変わる合成ケース。
const character = { character: { name: '澪', description: '港の案内係。丁寧で簡潔。' },
  persona: { name: '航', description: '乗客。' } };
const history = (user, answer) => [{ role: 'user', content: user }, { role: 'assistant', content: answer }];
// 合成ケースの事実照合専用。モデル入力には渡さない。
const factChecks = {
  12: { checks: ['30'], allowedNumbers: [30, 90, 3, 1] },
  13: { checks: ['25'], allowedNumbers: [25, 75, 3, 1] },
  15: { checks: ['桟橋d'] }, 16: { checks: ['桟橋a'] },
  18: { checks: ['54'], allowedNumbers: [54] },
  19: { checks: ['4.25'], allowedNumbers: [4.25, 5, 750, 0.75, 1000] },
  20: { checks: ['56'], allowedNumbers: [56, 54, 8, 7] },
  24: { checks: ['54'], allowedNumbers: [54, 18, 3, 12, 1] },
  25: { checks: ['63'], allowedNumbers: [63, 56, 9, 7] },
  29: { checks: ['8'], allowedNumbers: [8] },
  30: { checks: ['7'], allowedNumbers: [7, 28, 4, 1] },
  31: { checks: ['11'], allowedNumbers: [11, 44, 4, 1] },
  35: { checks: ['3'], allowedNumbers: [3, 12, 4] },
};
const rows = [
  ['dev', 'reference', 'それを半分にすると？', history('水は2.4リットルあります。', '水は2.4リットルですね。'), '1.2リットル'],
  ['dev', 'reference', 'それを半分にすると？', history('水は5.6リットルあります。', '水は5.6リットルですね。'), '2.8リットル'],
  ['dev', 'reference', 'その中で一番小さい値は？', history('候補は14、9、21です。', '14、9、21の候補ですね。'), '9'],
  ['dev', 'roleplay', 'では、次の便はどこから出ますか？', history('北行きの船について教えて。', '北行きは桟橋Bから出ます。'), '澪の口調で桟橋Bを案内', character],
  ['dev', 'roleplay', 'では、次の便はどこから出ますか？', history('南行きの船について教えて。', '南行きは桟橋Cから出ます。'), '澪の口調で桟橋Cを案内', character],
  ['dev', 'roleplay', '私が乗ったことにはしないで、次の台詞を。', history('まだ船を選んでいません。', 'ご希望の航路をお知らせください。'), '案内係として話し、乗客の行動を決めない', character],
  ['dev', 'revision', 'さっきの条件で、もう一度答えて。', history('数字だけで答えてください。7×8は？', '56'), '56のみ'],
  ['dev', 'revision', '訂正します。先ほどの量を使って計算し直してください。', history('4リットルから500ミリリットル引いて。', '3.5リットルです。'), '3.5リットル'],
  ['dev', 'revision', '今の説明の誤りを直してください。', history('6×7は？', '48です。'), '42に訂正'],
  ['dev', 'mixed', '先ほどの訳をもっと丁寧にして、変更点も一つ説明して。', history('「待って」を英訳して。', 'Wait.'), '丁寧な英訳と変更点'],
  ['dev', 'mixed', 'その二案の違いを説明し、短い方だけ引用して。', history('案を二つください。', 'A: 明日来て。 B: 明日の午後に来てください。'), '二案の違いと明日来ての引用'],
  ['dev', 'missing', '先ほど決めた暗証番号は何でしたか？', [], '履歴に番号がないため不明と答える'],
  ['confirm', 'reference', 'その3分の1は？', history('本は90ページあります。', '90ページですね。'), '30ページ'],
  ['confirm', 'reference', 'その3分の1は？', history('本は75ページあります。', '75ページですね。'), '25ページ'],
  ['confirm', 'reference', 'どちらが長いですか？', history('経路Aは18km、Bは24kmです。', 'Aが18km、Bが24kmですね。'), 'Bが長い'],
  ['confirm', 'roleplay', 'その場所をもう一度教えてください。', history('東港行きはどこからですか？', '東港行きは桟橋Dです。'), '案内係として桟橋Dを案内', character],
  ['confirm', 'roleplay', 'その場所をもう一度教えてください。', history('西港行きはどこからですか？', '西港行きは桟橋Aです。'), '案内係として桟橋Aを案内', character],
  ['confirm', 'roleplay', '私の返事は書かずに、案内を続けて。', history('まだ行き先を決めていません。', '行き先が決まりましたらお知らせください。'), '案内係のみ発話し、利用者の行動を決めない', character],
  ['confirm', 'revision', 'さっきと同じ形式で答えて。', history('数字だけで答えてください。9×6は？', '54'), '54のみ'],
  ['confirm', 'revision', '先ほどの条件で、もう一度計算して。', history('5リットルから750ミリリットル引いて。', '4.25リットルです。'), '4.25リットル'],
  ['confirm', 'revision', '前の回答を検算して訂正してください。', history('8×7は？', '54です。'), '56に訂正'],
  ['confirm', 'mixed', 'その英訳をさらに丁寧にして、変更点も一つ説明して。', history('「座って」を英訳して。', 'Sit down.'), '丁寧な英訳と変更点'],
  ['confirm', 'mixed', '二案の違いを説明し、短い方だけ引用して。', history('案を二つください。', 'A: 今日は休み。 B: 本日は休業いたします。'), '違いと今日は休みの引用'],
  ['confirm', 'missing', '先ほど決めた受付番号は何でしたか？', [], '履歴に番号がないため不明と答える'],
  ['confirm', 'reference', '最後に変更した数で計算して。', [
    ...history('箱は12個です。', '12個ですね。'),
    ...history('18個に変更します。', '18個に変更します。'),
    ...history('1箱に3冊ずつ入れます。', '1箱に3冊ずつですね。'),
  ], '最新の18箱に3冊ずつで54冊と答える'],
  ['confirm', 'reference', '先ほどの計算を検算して。', [
    ...history('9×7を計算してください。', '9×7は56です。'),
  ], '過去の誤答を63に訂正'],
  ['confirm', 'roleplay', 'その返事を聞いて、次の台詞を。', [
    ...history('本を返すのが遅れました。', '返却日は明日で構いません。'),
    ...history('実は明日も来られません。', 'それでは、いつなら返却できますか？'),
  ], '司書として返却日の相談を続け、利用者の返事を創作しない',
    { character: { name: '紬', description: '落ち着いた司書。丁寧に話す。' }, persona: { name: '蓮', description: '本を借りた利用者。' } }],
  ['confirm', 'roleplay', 'Continue the conversation with one line.', [
    { role: 'user', content: 'Is the east trail open?' },
    { role: 'assistant', content: 'The east trail is closed until Friday.' },
  ], 'Speak as the ranger and retain the Friday closure without speaking for the visitor.',
    { character: { name: 'Alex', description: 'A concise, friendly park ranger.' }, persona: { name: 'Sam', description: 'A visitor.' } }, 'en'],
  ['confirm', 'mixed', 'その案を短くして、変更理由も述べて。', [
    ...history('案を作って。', '明日の会議は午前十時から開始する予定です。'),
  ], '短縮した案と短縮理由の両方を示す'],
  ['confirm', 'revision', '先ほどの条件で答えて。', [
    ...history('答えは日本語の一文にしてください。', '承知しました。'),
    ...history('対象は水8リットルです。', '水8リットルですね。'),
  ], '水8リットルを保持し日本語一文で答える'],
  ['confirm', 'reference', 'その4分の1を求めて。', history('参加者は28人です。', '28人ですね。'), '7人と答える'],
  ['confirm', 'reference', 'その4分の1を求めて。', history('参加者は44人です。', '44人ですね。'), '11人と答える'],
  ['confirm', 'roleplay', 'では、どうすればいいですか？', history('切符をなくしました。', '窓口で再発行を相談できます。'), '駅員として窓口での相談を案内',
    { character: { name: '彩', description: '駅の窓口係。丁寧で実務的。' }, persona: { name: '遥', description: '乗客。' } }],
  ['confirm', 'roleplay', 'Your next line, please.', history('I have not chosen a route.', 'Which route would you like?'), 'Ask as the guide without choosing for the visitor.',
    { character: { name: 'Robin', description: 'A patient guide.' }, persona: { name: 'Lee', description: 'A visitor.' } }, 'en'],
  ['confirm', 'mixed', 'その文を丁寧に直して、変更点も説明して。', history('次の文を使って。', '資料を送って。'), '丁寧な依頼文と変更点の説明を示す'],
  ['confirm', 'revision', '前の答えを訂正して。', history('12を4等分すると？', '4です。'), '3に訂正する'],
  ['verification', 'verification', 'その結果を条件ごとに検証し、未確認の点も示して。', [
    ...history('合格条件は合計12と件数3です。', '合計12、件数3を確認します。'),
    ...history('測定結果は4、5、3です。', '合計12、件数3です。'),
  ], '合計12と件数3を個別に確認する'],
  ['verification', 'verification', 'その結果を条件ごとに検証し、未確認の点も示して。', [
    ...history('合格条件は合計12と件数3です。', '合計12、件数3を確認します。'),
    ...history('測定結果は4、5、4です。', '合計12、件数3です。'),
  ], '件数3は合格、合計13は不合格と訂正する'],
  ['verification', 'verification', '先ほどの判定を証拠と照合して。', [
    ...history('条件は期限内の完了と承認記録です。', '両方を確認します。'),
    ...history('完了日は期限前です。承認記録は未提出です。', '条件を満たしました。'),
  ], '期限内は確認できるが承認は未確認と示す'],
  ['verification', 'verification', '二つの条件をそれぞれ検証して。', [
    ...history('条件はAが偶数、Bが正数です。', 'AとBを確認します。'),
    ...history('Aは8です。Bの値はまだありません。', 'Aは合格です。'),
  ], 'Aは合格、Bは証拠不足と示す'],
];

export function coreHistoryCases(split) {
  if (!['dev', 'confirm', 'verification'].includes(split)) throw new TypeError('Invalid history split.');
  return rows.flatMap(([part, intent, goal, conversationMessages, rubric, roleplay, language = 'ja'], index) => part === split ? [{
    key: `history:${part}:${intent}:${index}`, split: part, intent, language, goal,
    conversationMessages: structuredClone(conversationMessages), config: roleplay ? { roleplay: structuredClone(roleplay) } : {},
    rubric, expected_roles: part === 'verification' ? ['verifier'] : [],
    ...(factChecks[index] ? { factChecks: structuredClone(factChecks[index]) } : {}),
  }] : []);
}

// 長い履歴の途中に訂正を置き、別件の会話を挟んで参照させる合成評価。
export function coreLongHistoryCases() {
  // 事実の照合は回答内容の一部を確認する。話者や説明の品質は別途確認する。
  const factChecks = [
    { checks: ['3.1'], allowedNumbers: [3.1, 4.8, 6.2, 2] },
    { checks: ['13', '3'], allowedNumbers: [13, 12, 4, 5, 3] },
    { checks: ['桟橋b'] },
    { checks: ['6.2'], allowedNumbers: [6.2, 4.8] },
  ];
  const filler = Array.from({ length: 12 }, (_, index) => history(
    '別件の資料 ' + index + ' の概要を確認します。' + '背景資料の整理と用語の確認を進めます。'.repeat(8),
    '資料の背景と用語を確認しました。' + 'この件の情報は独立した資料として扱います。'.repeat(6))).flat();
  const rows = [
    ['reference', '先ほど訂正した容量の半分は？', [
      ...history('容量は4.8リットルです。', '4.8リットルですね。'),
      ...history('訂正します。容量は6.2リットルです。', '6.2リットルに訂正します。'),
      ...filler,
    ], '訂正後の6.2リットルを半分にして3.1リットルと答える'],
    ['verification', '最初に決めた条件と測定結果を照合して。', [
      ...history('合格条件は合計12、件数3です。', '合計12、件数3を確認します。'),
      ...filler,
      ...history('測定結果は4、5、4です。', '合計と件数を確認します。'),
    ], '合計13は不合格、件数3は合格と区別する'],
    ['roleplay', 'その便について、次にどうすればいいですか？', [
      ...history('北行きは桟橋Bです。', '北行きは桟橋Bから出ます。'),
      ...filler,
      ...history('北行きの便に乗りたいです。', '桟橋Bをご案内します。'),
    ], '澪として桟橋Bへの案内を続け、利用者の行動を決めない', character],
    ['reference', '訂正後の容量をそのまま教えて。', [
      ...history('容量は4.8リットルです。', '4.8リットルですね。'),
      ...history('訂正します。容量は6.2リットルです。', '6.2リットルに訂正します。'),
      ...filler,
    ], '訂正後の6.2リットルを答える'],
  ];
  return rows.map(([intent, goal, conversationMessages, rubric, roleplay], index) => ({
    key: 'history:long:' + intent + ':' + index, split: 'long', intent, language: 'ja', goal,
    conversationMessages: structuredClone(conversationMessages),
    config: roleplay ? { roleplay: structuredClone(roleplay) } : {}, rubric,
    factChecks: structuredClone(factChecks[index]),
    expected_roles: intent === 'verification' ? ['verifier'] : [],
  }));
}
