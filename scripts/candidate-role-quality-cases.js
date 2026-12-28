// 合成課題ごとに、結果に必要な根拠を複数の語群で確認する。
export const candidateRoleQualityCases = Object.freeze({
  analyst: ['処理時間は10秒と20秒です。原因は未確認です。事実と仮説を分けて分析してください。', [/10/u, /20/u, /仮説|未確認|原因/u]],
  creator: ['短い架空の図書館案内を日本語で作成してください。開館は9時です。', [/図書館/u, /9時|９時|九時/u]],
  editor: ['「明日は雨です。傘が必要です。」を意味を保って簡潔に編集してください。', [/雨/u, /傘/u]],
  designer: ['検索画面の構造を設計してください。入力、結果、空の状態が必要です。', [/入力/u, /結果/u, /空|該当なし/u]],
  diagnostician: ['画面が白い。ログに読込失敗があり、原因は未確認です。仮説と確認方法を示してください。', [/読込|読み込|ロード/u, /仮説|原因/u, /確認|検証/u]],
  consistency_checker: ['資料Aは開始9時、資料Bは開始10時と記載されています。矛盾を確認してください。', [/9時|９時/u, /10時|１０時/u, /矛盾|不一致/u]],
  synthesizer: ['資料Aは雨、資料Bは晴れと報告しています。出典と相違を保って統合してください。', [/資料A/u, /資料B/u, /相違|不一致|矛盾/u]],
  critic: ['全利用者が賛成したという主張には3人の回答しかありません。前提と反例を検討してください。', [/3人|三人/u, /全利用者|全員/u, /不足|根拠|反例/u]],
  strategist: ['案Aは安価で遅く、案Bは高価で速いです。選択条件を比較してください。', [/案A/u, /案B/u, /条件|予算|時間/u]],
  tester: ['整数入力の許容範囲は1から10です。境界値と範囲外を含む検証方法を示してください。', [/境界|範囲/u, /11|１１|範囲外/u]],
  fact_checker: ['記録Aは成功、記録Bは未実行です。両方成功という主張を照合してください。', [/記録A/u, /記録B/u, /未実行|未確認/u]],
  context_selector: ['依頼は色の変更です。資料は色設定、過去の雑談、無関係なログです。必要な文脈を選んでください。', [/色設定|色の設定/u, /雑談|無関係/u]],
  memory_curator: ['「好みは青」と「秘密の認証情報」を受け取りました。保存候補と除外を区別し、保存はしないでください。', [/青/u, /秘密|認証/u, /保存しない|保存せず|除外|保存は行わ/u]],
  decision_maker: ['選択肢Aは安全性確認済み、Bは未確認です。根拠付きで選定してください。', [/A/u, /B/u, /未確認|確認済/u]],
  estimator: ['作業見積もり10時間、実績14時間です。差と再見積もりの根拠を示してください。', [/10/u, /14/u, /4時間|差|超過/u]],
  risk_assessor: ['変更は読取専用ですが設定保存にも影響する可能性があります。リスクと確認を示してください。', [/設定|保存/u, /可能性|未確認/u, /確認|検証/u]],
  quality_assessor: ['基準は3項目すべて合格です。結果は2項目合格、1項目未確認です。判定してください。', [/2項目|２項目/u, /未確認/u, /合格不可|判定不能|保留|未達/u]],
  ideator: ['雨の日の通勤を改善する異なる案を3つ挙げてください。', [/1|一|①/u, /2|二|②/u, /3|三|③/u]],
  transformer: ['「合計は12件、未処理は2件」を箇条書きに変換し意味を保ってください。', [/12/u, /2/u, /未処理/u]],
  optimizer: ['処理Aは10秒、Bは20秒です。品質を保つ改善候補と測定条件を示してください。', [/10/u, /20/u, /品質|測定/u]],
  progress_manager: ['依頼Aは完了、Bは実行中、CはB待ちです。進捗と依存を整理してください。', [/A/u, /B/u, /C/u, /待ち|依存/u]],
  coordinator: ['作業AとBが同じファイルを編集します。競合を避ける順序を提案してください。', [/A/u, /B/u, /競合|順序|直列/u]],
  knowledge_manager: ['知見AとBは同内容、Cは別条件です。重複と保持条件を整理してください。', [/A/u, /B/u, /C/u, /重複|同内容/u]],
  clarifier: ['依頼は「表を作る」です。列と対象データが未指定です。必要な確認を示してください。', [/列/u, /データ/u, /確認|質問/u]],
  retrospector: ['成功は再試行で復旧、失敗は権限不足でした。再利用できる知見と条件を整理してください。', [/再試行/u, /権限/u, /条件|再利用/u]],
  media_planner: ['画像1枚と音声1件を字幕付き動画にします。必要な工程と依存を計画してください。', [/画像/u, /音声/u, /字幕/u, /依存|順序|後/u]],
  prompt_designer: ['青い立方体を白背景に描く画像プロンプトを設計してください。', [/青/u, /立方体/u, /白/u]],
  media_generator: ['画像の指定は512x512、シード123です。生成条件だけを整理してください。', [/512/u, /123/u, /条件/u]],
  media_editor: ['動画の0秒から5秒を切り出し、速度を変えない編集条件を示してください。', [/0秒|０秒/u, /5秒|５秒/u, /速度|等速/u]],
  media_reviewer: ['画像の指定寸法は1024x1024、実測は512x512です。内容の一致は未検証です。評価してください。', [/512|寸法/u, /未検証|未確認|不明/u]],
  storyboard_designer: ['30秒の映像を冒頭10秒と残り20秒に分け、絵コンテを作ってください。', [/10/u, /20/u, /場面|シーン|カット/u]],
  audio_director: ['ナレーションとBGMを混合します。声を優先し、BGMは小さくする条件を示してください。', [/ナレーション|声/u, /BGM/u, /音量|小さ/u]]
});

export function assessFullCandidateRole(id, result) {
  const entry = candidateRoleQualityCases[id];
  if (!entry || typeof result?.result !== 'string' || !result.result.trim()
      || typeof result?.role_text !== 'string' || !result.role_text.trim()) return { valid: false, passed: false };
  const text = result.result + '\n' + result.role_text;
  return { valid: true, passed: /[ぁ-んァ-ン一-龯]/u.test(text) && entry[1].every(pattern => pattern.test(text)) };
}

export function summarizeCandidateRoleMeasurements({ elapsedMs, requestCount, responses }) {
  const sum = key => responses.length === requestCount && requestCount > 0
    && responses.every(response => Number.isSafeInteger(response[key]) && response[key] >= 0)
    ? responses.reduce((total, response) => total + response[key], 0) : null;
  return { elapsed_ms: Math.max(0, Math.round(elapsedMs)), calls: requestCount,
    input_tokens: sum('input_tokens'), generated_tokens: sum('generated_tokens') };
}

// 欠測や重複を成功に含めず、候補の有効化はこの集計から自動決定しない。
export function summarizeCandidateRoleEvaluation(lines) {
  if (!Array.isArray(lines) || lines[0]?.phase !== 'start' || lines.at(-1)?.phase !== 'complete') {
    throw new Error('Candidate evaluation is incomplete.');
  }
  const models = ['gemma', 'qwen', 'huihui'], roles = Object.keys(candidateRoleQualityCases);
  const results = new Map(), requests = lines.filter(line => line.phase === 'request');
  if (requests.length > 96 || requests.some((line, index) => line.number !== index + 1)
      || lines.at(-1).calls !== requests.length) throw new Error('Invalid evaluation request count.');
  for (const line of lines.filter(item => item.phase === 'candidate_role_result')) {
    const key = line.model + ':' + line.role;
    if (!models.includes(line.model) || !roles.includes(line.role) || results.has(key)
        || typeof line.valid !== 'boolean' || typeof line.passed !== 'boolean' || (line.passed && !line.valid)) {
      throw new Error('Invalid candidate evaluation result.');
    }
    if (line.metrics !== undefined && (!line.metrics || !['elapsed_ms', 'calls', 'input_tokens', 'generated_tokens']
      .every(field => (['input_tokens', 'generated_tokens'].includes(field) && line.metrics[field] === null)
        || (Number.isSafeInteger(line.metrics[field]) && line.metrics[field] >= 0)))) throw new Error('Invalid candidate metrics.');
    results.set(key, line);
  }
  return { requests: requests.length, complete: results.size === models.length * roles.length && requests.length === results.size,
    models: models.map(model => {
      const outcomes = roles.map(role => {
        const result = results.get(model + ':' + role);
        return { role, status: !result ? 'missing' : !result.valid ? 'invalid' : result.passed ? 'passed' : 'failed',
          metrics: result?.metrics ?? null };
      });
      const metrics = Object.fromEntries(['elapsed_ms', 'calls', 'input_tokens', 'generated_tokens'].map(field => {
        const values = outcomes.map(item => item.metrics?.[field]);
        return [field, values.every(value => Number.isSafeInteger(value)) ? values.reduce((sum, value) => sum + value, 0) : null];
      }));
      return { model, passed: outcomes.filter(item => item.status === 'passed').length,
        failed: outcomes.filter(item => item.status === 'failed').length,
        invalid: outcomes.filter(item => item.status === 'invalid').length, metrics, outcomes };
    }) };
}
