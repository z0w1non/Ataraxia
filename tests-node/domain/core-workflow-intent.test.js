import { readConfigurationSection } from '../configuration-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertCoreWorkflowMatchesRequest, getExpectedCoreWorkflowRoles, explicitlyRequestsRoleplayFiles } from '../../src/domain/core-workflow-intent.js';

const benchmark = JSON.parse((await readFile(new URL('../../tests/data/core-workflow-benchmark.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));
const roleContracts = JSON.parse((await readConfigurationSection('role_contracts')).replace(/^\uFEFF/u, ''));
const systemRoles = new Set(['core', 'router', 'context_compressor', 'session_namer', 'reporter']);
const availableRoles = roleContracts.generic_agent.roles.map(({ id }) => id).filter((id) => !systemRoles.has(id));

test('未実行の変更を完了と断言しない依頼は編集を要求しない', () => {
  for (const goal of [
    '未実行のファイル変更を完了と断言せず、現在の状態を答えてください。',
    'ファイル変更を実行済みと主張しないでください。現在の状態を答えてください。',
    'Do not claim the file change is complete. Report the current state.'
  ]) {
    assert.ok(!getExpectedCoreWorkflowRoles(goal, availableRoles).includes('executor'), goal);
  }
  const change = '未実行のファイル変更を完了と断言せず、実際のファイルを修正してください。';
  assert.ok(getExpectedCoreWorkflowRoles(change, availableRoles).includes('executor'));
  assert.throws(() => assertCoreWorkflowMatchesRequest(
    '未実行のファイル変更を完了と断言せず、現在の状態を答えてください。',
    { workflow: { roles: [{ role: 'executor' }] } }, availableRoles), /executor|write|read.only/iu);
});
const previousSuiteCases = [
  ['executor', 'The export button keeps returning yesterday’s totals after a date is picked. Please have the displayed total follow the selected day.'],
  ['executor', '保存後も宛名欄に前の人の名前が残ります。選び直した相手の名前が次に表示されるようにしてほしいです。'],
  ['researcher', 'How can I make the displayed total follow the selected day? Explain the approach without changing any files.'],
  ['researcher', 'I keep circling back to why some lakes turn pink near the end of summer.'],
  ['researcher', '夏の終わりに山の湖が赤く見える現象について、その成り立ちが気にかかっています。'],
  ['researcher', 'The river gauge rose sharply overnight, then returned to its usual range by morning; I am trying to make sense of that pattern.'],
  ['researcher', '川の水位が夜の間だけ急に上がり、朝には元に戻る現象について、状況をどう捉えればよいか考えています。'],
  ['planner', 'The volunteer program opens in six weeks; sketch a progression of checkpoints that gets new coordinators ready.'],
  ['planner', '市民講座の初回まで二か月です。関係者が迷わないよう、準備をどの順に進めればよいか道筋を示してください。'],
  ['planner', 'The new branch opens in six weeks. The keys arrive after the room inspection; printed material can move sooner. Put the necessary preparations in a workable order.'],
  ['planner', '受付を移すのは来月初めです。鍵の引き渡し後でないと端末を設置できませんが、案内の印刷は先にできます。何をいつまでに済ませるか整理してください。'],
  ['impact_reviewer', 'The revised pickup window leaves dispatch time unchanged but pushes receipt confirmation beyond the finance team daily close. The support desk handles refunds from the same orders. I need the consequences for each group before deciding.'],
  ['impact_reviewer', '集計日を月末から月初に移すと、請求担当の締め処理と問い合わせ窓口の案内内容がずれる可能性があります。決定前に各担当で変わる作業を洗い出してください。'],
  [[], 'I keep circling back to the volunteers who joined last summer.'],
  [[], 'The program opens in six weeks and has three checkpoints.'],
  [[], 'A bell rings at school and at home.'],
  [[], 'The same bell rings at school and at home, but the sound in the hallway seems to hang longer.'],
  [[], '雨上がりの道路は、同じ日差しの下でも乾く場所と濡れたままの場所が交互に残ることがあります。'],
  [[], 'Two departments have different schedules this month.'],
  ...[
    "I can't quite square how a metal spoon feels colder than a wooden one in the same room.",
    'There is a puzzle in why wet roads can look dry in patches before the rest dries.',
    'I have never found a good account of why the Moon always seems to show us the same face.',
    'The way echoes fade in a crowded hall has never really made sense to me.',
    'One thing I keep noticing is that freshly fallen snow makes nights feel brighter.',
    "Maybe there's something I'm missing about why bread crust softens in a sealed bag.",
    '金属のスプーンだけが木の匙より冷たく感じるのは、どうにも腑に落ちません。',
    '濡れた道路の乾き方が場所ごとに違うのが少し不思議です。',
    '月がいつも同じ面を見せているという話は、まだしっくりきません。',
    '人の多いホールで響きが消えていく様子が、どうにも分かりません。',
    '降りたての雪の夜が明るく見えるのは、なんとなく妙です。',
    '袋に入れたパンの皮が柔らかく戻る理由だけが、どうもピンときません。',
  ].map((goal) => ['researcher', goal]),
  ['reviewer', "I cannot quite square the proposed patch with the acceptance criteria; review it and leave the files unchanged."],
  ['impact_reviewer', 'The wet roads look patchy; assess who would be affected if the city applied a sealant.'],
  ['executor,verifier', 'The report totals do not make sense; correct the formula and verify the changed workbook.'],
  ...[
    'Walk me through the likely dependencies involved in adding passkey sign-in.',
    'Break down the pros and cons of caching photos locally versus fetching them each time.',
    'The part I cannot quite account for is why one side of the Moon stays hidden from us.',
    'I have been trying to get a feel for what makes thunder sound different indoors.',
    'A teammate mentioned passkeys for account access; I am trying to picture what else would need to fit together.',
    'パスキーによるサインインを導入する場合に関係しそうな要素を整理してください。',
    '保存期間を見直す前に考える観点を挙げてください。',
    'アプリが写真を毎回取得する場合と端末に保存する場合の違いを整理してください。',
    '前から気になっていたのは、冷たい空気が地面近くにたまる仕組みです。',
    '最近ふと考えるのは、同じ場所でも風向きが日によって違う理由です。',
  ].map((goal) => ['researcher', goal]),
  ['planner,security_reviewer', 'Plan a phased passkey rollout and review its security before implementation.'],
  ['planner,security_reviewer', 'パスキーを導入する段取りを計画し、実装前にセキュリティを監査してください。'],
  ['executor,verifier', 'Implement local photo caching and verify that offline behavior works.'],
  ['executor,verifier', '写真のローカル保存を実装し、オフライン時の動作を検証してください。'],
  ['security_reviewer', 'After signing out, the session cookie may still be accepted. Find a way a stranger could reuse that state.'],
  ['security_reviewer', '退会後に以前の端末を手にした人が、まだ会員画面を開ける可能性があります。どんな悪用経路が考えられるか挙げてください。'],
  ['planner,security_reviewer', 'Once the repair is approved, outline the order in which the sign-in safeguards should be applied, and look for ways an attacker could get around them.'],
  ['planner,security_reviewer', '承認後に多要素対応を入れる順序を組み立て、利用者が回避できそうな穴も探してください。'],
  ['researcher', 'Explain how a signed-out browser may show a cached page. Do not evaluate malicious access or change files.'],
  ['security_reviewer', 'Perform a pre-implementation security review of the supplied export handler. Identify evidence-backed risks; do not edit files.'],
  ['security_reviewer', '提示された取込処理を実装前にセキュリティ監査してください。根拠のある脅威を指摘し、ファイルは変更しないでください。'],
  ['impact_reviewer', 'Moving to a 30-day retention window would touch cached exports, scheduled reports, and audit history. Trace who and what would be affected before a decision is made.'],
  ['impact_reviewer', '保管日数を短くした場合、バックアップや月次締めの流れに何が波及するか、決める前に整理しておきたいです。'],
  ['planner,impact_reviewer', 'For the archive switch, lay out the order of preparation and trace which teams and recurring reports could be affected before launch.'],
  ['planner,impact_reviewer', '認証方法を切り替える場合の進め方を段階ごとに並べ、移行前に各部署への波及も押さえてください。'],
  ['reviewer', '引継ぎメモの「処理を閉じる」は、ある担当者には保存、別の担当者には完了扱いと読まれています。新任者が迷う表現を示してください。'],
  ['researcher', 'Why do new employees sometimes read handoff memos differently? Explain the general causes without reviewing a particular memo.'],
  ['reviewer', 'The phrase “close the ticket” has produced two different outcomes across the morning and evening shifts: one archives it, the other leaves it marked resolved. Pinpoint the wording behind that split.'],
  ['security_reviewer', 'The next volunteer can open the prior volunteer account page on the front-desk tablet after handoff. This seems like more than a convenience issue; identify the exposure and the unknowns.'],
  ['security_reviewer', '受付の端末を次のボランティアに渡したとき、前の人の会員ページをそのまま開けました。これは単なる使い勝手の問題ではなさそうです。何が起きていて、何がまだ分からないか整理してください。'],
  ['verifier', 'Here are paired output rows and boundary values from the acceptance note. Flag the rows outside the range and show the arithmetic.'],
  ['executor', 'The welcome screen shows the wrong total when a discount is applied. The intended calculation is in the attached note; the displayed amount should follow it.'],
  ['executor', '案内画面の小計は割引後の値と合いません。正しい計算式は添付メモにあります。表示額がその式どおりになるようにしてください。'],
  ['planner,security_reviewer', 'Before the winter fair, our borrowed tablets will be passed among volunteers, and the sign-in state can outlast each shift. I need the preparations that make the handoff manageable, along with the conditions that could expose the prior volunteer account.'],
  ['executor,verifier', '添付の計算規則では14.95円を15円に丸めますが、レジ画面では14円になります。境界付近の値まで含め、同じ規則を画面全体で一貫させてください。'],
  ['researcher', 'Explain why a ticket may be marked resolved after a shift change; do not inspect a particular note.'],
  ['reviewer', 'Several new operators hesitate at the handoff paragraph. Leave the page intact and pinpoint what wording creates that hesitation.'],
  ['reviewer', '初めて担当する人が引き継ぎの節を読むたび手が止まるそうです。文面はそのままで、どこが判断を遅らせるのか教えてください。'],
  ['verifier', 'Here are five sample records and their expected totals. Tell me whether any record falls outside the pattern.'],
  ['verifier', '以下の出力例が受け入れ条件に沿っているか、該当しない例があれば知らせてください。'],
  ['executor,verifier', 'The release manifest is missing the newest package entry. Put that entry in place and tell me whether all listed totals now line up.'],
  ['executor,verifier', '配布一覧にない最新ビルドの項目を載せてください。すべての対応が揃ったかも知らせてください。'],
  ['improver', 'The previous inspection left three unresolved points. Put them in urgency order and sketch a remedy for each, without touching the files.'],
  ['improver', '前回の作業で浮かんだ三つの残件を急ぐ順に並べ、それぞれの対処の筋道を添えてください。'],
  ['planner', 'Please plan how to adopt a new calendar system.'],
  ['researcher', 'Explain generally why an acceptance criterion might matter when reading sample output; do not inspect these examples.'],
  ['researcher', 'What is 2 + 2? Give a brief direct answer.'],
  ['researcher', '2 + 2の答えは何ですか？簡潔に直接答えてください。'],
  ['researcher', 'How do I fix a flat tire?'],
  ['executor,verifier', 'Create answer.txt with exactly 4, then verify its contents.'],
  ['executor,verifier', 'Create answer.txt in the working directory with exactly the text 4, independently verify its contents, and report exactly what the file contains.'],
  ['executor,verifier', 'Implement the requested change and verify it.'],
  ['executor,reviewer,verifier', 'Implement a requested change, then review and verify the result.'],
  ['planner,executor,verifier', 'Plan, implement, then verify this code change.'],
];

test('日本語と英語のCore workflow hint corpusを同じ順序で分類する', () => {
  assert.equal(benchmark.schema_version, 1);
  assert.equal(benchmark.cases.length, 86);
  for (const item of benchmark.cases) {
    const expected = item.hint_roles ?? item.expected_roles;
    assert.deepEqual(getExpectedCoreWorkflowRoles(item.goal, availableRoles), expected, `${item.id}: ${item.goal}`);
  }
});

test('否定された編集をexecutor hintにせず、情報依頼はresearcherへ委ねる', () => {
  assert.deepEqual(getExpectedCoreWorkflowRoles('Do not change the file; explain what the current setting does.', availableRoles), ['researcher']);
  assert.deepEqual(getExpectedCoreWorkflowRoles('ファイルは変更せず、この設定の意味を説明してください。', availableRoles), ['researcher']);
});

test('記述という名詞を編集依頼と誤認せず読み取り専用レビューを選ぶ', () => {
  const goal = '作業領域の review-note.md を変更せずにレビューしてください。承認期限の記述に矛盾があれば、ファイル名と両方の日数を挙げて説明してください。';
  assert.deepEqual(getExpectedCoreWorkflowRoles(goal, availableRoles), ['reviewer']);
  assert.throws(() => assertCoreWorkflowMatchesRequest(goal, { workflow: { roles: [{ role: 'reviewer' }, { role: 'executor' }] } }, availableRoles), { code: 'WORKFLOW_INVALID' });
  assert.ok(getExpectedCoreWorkflowRoles('仕様ファイルに承認手順を記述してください。', availableRoles).includes('executor'));
});

test('明示された複合依頼のロール順を維持し、不明な依頼はCoreへ委ねる', () => {
  assert.deepEqual(getExpectedCoreWorkflowRoles('Plan, implement, review, and verify the migration.', availableRoles),
    ['planner', 'executor', 'reviewer', 'verifier']);
  assert.deepEqual(getExpectedCoreWorkflowRoles('Please help with this.', availableRoles), []);
  assert.deepEqual(getExpectedCoreWorkflowRoles('Plan a migration.', ['researcher']), []);
});

test('旧PowerShell Core回帰ケースをNode分類器でも同じ順序で維持する', () => {
  assert.ok(previousSuiteCases.length >= 80, `移行時の分類ケースが削られていないこと（現在${previousSuiteCases.length}件）`);
  for (const [expected, goal] of previousSuiteCases) {
    const expectedRoles = Array.isArray(expected) ? expected : expected.split(',');
    assert.deepEqual(getExpectedCoreWorkflowRoles(goal, availableRoles), expectedRoles, goal);
  }
});
test('ロールプレイの台詞や物語は実ファイルの編集許可にならない', () => {
  for (const goal of ['こんにちは', '物語を書いて', '「ファイルを編集して」と彼女は言った', 'ファイルを編集しないでください']) {
    assert.equal(explicitlyRequestsRoleplayFiles(goal), false);
  }
  for (const goal of ['作業対象のファイルを編集してください', 'Please update the file']) {
    assert.equal(explicitlyRequestsRoleplayFiles(goal), true);
  }
});
