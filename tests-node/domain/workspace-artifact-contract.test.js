import test from 'node:test';

test('評価で構成する見出しは節本文の省略を許し、未記載の見出しは拒否する', () => {
  const task = { goal: 'brief.md を作成。互換性、依存関係、運用影響を評価してください。「方針」「復旧」の見出しを含めてください。見出しごとに箇条書き1件。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","互換性を評価してください。","依存関係を評価してください。","運用影響を評価してください。","「方針」「復旧」の見出しを含めてください。","見出しごとに箇条書き1件。"],"evaluation_items":["互換性","依存関係","運用影響"],"quote_evidence":false,"artifact":{"headings":["方針","復旧"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":1,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const result = { artifact_sections: { 復旧: '- 旧方式に戻す。' }, artifact_evaluations: {
    互換性: { heading: '方針', assessment: '端末の対応を確認する。', conclusion: '非対応は旧方式を使う。' },
    依存関係: { heading: '方針', assessment: '認証基盤を確認する。', conclusion: '接続試験後に切り替える。' },
    運用影響: { heading: '方針', assessment: '窓口の対応を確認する。', conclusion: '手順を更新して周知する。' },
  } };
  const content = normalizeRequiredArtifactChanges(task, result).file_changes[0].operations[0].lines.join('\n');
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md', content }]), true);
  assert.throws(() => normalizeRequiredArtifactChanges(task, { ...result, artifact_sections: {} }),
    { code: 'ARTIFACT_SECTIONS_MISSING' });
});

test('評価が割り当てられていない見出しを再試行へ通知する', () => {
  const task = { goal: 'brief.md を作成。互換性、依存関係、運用影響を評価してください。「方針」「復旧」の見出しを含めてください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","互換性を評価してください。","依存関係を評価してください。","運用影響を評価してください。","「方針」「復旧」の見出しを含めてください。"],"evaluation_items":["互換性","依存関係","運用影響"],"quote_evidence":false,"artifact":{"headings":["方針","復旧"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const entry = { heading: '方針', assessment: '対応端末を確認する。', conclusion: '旧方式を維持する。' };
  const result = { artifact_evaluations: {
    互換性: entry, 依存関係: { ...entry, assessment: '認証基盤を確認する。' },
    運用影響: { ...entry, assessment: '担当者を確認する。' },
  } };
  assert.throws(() => normalizeRequiredArtifactChanges(task, result), error =>
    error.code === 'ARTIFACT_EVALUATION_HEADING_MISSING' && error.message.includes('復旧'));
});

test('復旧見出しに移行の説明だけを割り当てた成果物を拒否する', () => {
  const task = { interpretation: { evaluation_items: ['État', 'Flux'], failure_handling_items: ['Flux'],
    artifact: { headings: ['Décision', 'Suite'], independent_headings: ['Suite'], actions: [{ path: 'brief.md', action: 'create' }] } } };
  const result = { artifact_sections: { Suite: '- Continuer après examen.' }, artifact_evaluations: {
    État: { heading: 'Décision', assessment: 'Évaluer les données.', conclusion: 'Conserver les données.' },
    Flux: { heading: 'Décision', assessment: 'Examiner le flux.', conclusion: 'Reporter le changement.' },
  } };
  assert.throws(() => normalizeRequiredArtifactChanges(task, result), { code: 'ARTIFACT_EVALUATIONS_INVALID' });
  result.artifact_evaluations.Flux.failure_handling = 'Conserver le flux précédent.';
  assert.doesNotThrow(() => normalizeRequiredArtifactChanges(task, result));
});
test('構造化評価で埋まらない節を補完対象として返す', () => {
  const task = { goal: 'brief.md を作成。互換性、依存関係、運用影響を評価してください。「方針」「復旧手順」の見出しを含めてください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","互換性を評価してください。","依存関係を評価してください。","運用影響を評価してください。","「方針」「復旧手順」の見出しを含めてください。"],"evaluation_items":["互換性","依存関係","運用影響"],"quote_evidence":false,"artifact":{"headings":["方針","復旧手順"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const result = { artifact_sections: { 復旧手順: '- 旧方式へ戻す。' }, artifact_evaluations: {
    互換性: { heading: '方針', assessment: '対応端末を確認する。', conclusion: '旧方式を維持する。' },
    依存関係: { heading: '方針', assessment: '認証基盤を確認する。', conclusion: '接続試験を実施する。' },
    運用影響: { heading: '方針', assessment: '窓口を確認する。', conclusion: '担当者へ周知する。' },
  } };
  const missing = { ...result, artifact_sections: {}, artifact_evaluations: {
    ...result.artifact_evaluations, 互換性: { ...result.artifact_evaluations.互換性 },
  } };
  assert.throws(() => normalizeRequiredArtifactChanges(task, missing), error =>
    error.code === 'ARTIFACT_SECTIONS_MISSING' && error.missingHeadings?.includes('復旧手順'));
  assert.doesNotThrow(() => normalizeRequiredArtifactChanges(task, result));
});

test('不足節と復旧操作のない節を同時に補完対象へ返す', () => {
  const task = { interpretation: { evaluation_items: ['État', 'Flux'], failure_handling_items: ['Flux'],
    artifact: { headings: ['Décision', 'Suite'], independent_headings: ['Suite'], actions: [{ path: 'brief.md', action: 'create' }] } } };
  const result = { artifact_sections: {}, artifact_evaluations: {
    État: { heading: 'Décision', assessment: 'Examiner les données.', conclusion: 'Les conserver.' },
    Flux: { heading: 'Décision', assessment: 'Examiner le flux.', conclusion: 'Reporter le changement.', failure_handling: 'Conserver le flux précédent.' },
  } };
  assert.throws(() => normalizeRequiredArtifactChanges(task, result), error =>
    error.code === 'ARTIFACT_SECTIONS_MISSING' && error.missingHeadings.includes('Suite'));
});
test('既存データと依存関係の評価には対象に対応する確認内容を要求する', () => {
  const task = { interpretation: { evaluation_items: ['A', 'B'], artifact: {
    headings: ['Décision'], actions: [{ path: 'brief.md', action: 'create' }] } } };
  const result = { artifact_evaluations: {
    A: { heading: 'Décision', assessment: 'Examiner les entrées.', conclusion: 'Conserver les valeurs.' },
    B: { heading: 'Décision', assessment: 'Comparer les sorties.', conclusion: 'Reporter la décision.' },
  } };
  assert.doesNotThrow(() => normalizeRequiredArtifactChanges(task, result));
  result.artifact_evaluations.B.assessment = '';
  assert.throws(() => normalizeRequiredArtifactChanges(task, result), { code: 'ARTIFACT_EVALUATIONS_INVALID' });
});
test('不足資料が明示された場合は構造化された未確認事項を記載する', () => {
  const task = { goal: 'brief.md を作成。作業対象は空で実装資料がないため、「方針」「未確認事項」の見出しを含めてください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","作業対象は空で実装資料がないため、「方針」「未確認事項」の見出しを含めてください。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["方針","未確認事項"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"未確認事項","forbidden_paths":[]}} };
  const result = { artifact_sections: { 方針: '- 段階的に移行する。' }, artifact_unknowns: { heading: '未確認事項',
    missing_evidence: '実装資料は未提供。', unverified_detail: '未確認事項：対応端末の対象範囲' } };
  const content = normalizeRequiredArtifactChanges(task, result).file_changes[0].operations[0].lines.join('\n');
  assert.match(content, /実装資料は未提供/u);
  assert.match(content, /未確認.*対応端末の対象範囲/u);
});

test('実装資料がない依存関係の評価を完了済みと断定しない', () => {
  const task = { interpretation: { evaluation_items: ['Flux'], artifact: {
    headings: ['Décision', 'Inconnues'], unknowns_heading: 'Inconnues', actions: [{ path: 'brief.md', action: 'create' }] } } };
  const result = { artifact_unknowns: { heading: 'Inconnues', missing_evidence: '', unverified_detail: 'Le flux reste à vérifier.' },
    artifact_evaluations: { Flux: { heading: 'Décision', assessment: 'Examiner le flux.', conclusion: 'Reporter la décision.' } } };
  assert.throws(() => normalizeRequiredArtifactChanges(task, result), { code: 'ARTIFACT_UNCERTAINTY_INVALID' });
  result.artifact_unknowns.missing_evidence = 'Le code source est absent.';
  assert.doesNotThrow(() => normalizeRequiredArtifactChanges(task, result));
});
test('直接生成したファイルにも項目別の具体的な確認を要求する', () => {
  const task = { interpretation: { evaluation_items: ['Flux'], artifact: {
    headings: ['Décision', 'Inconnues'], unknowns_heading: 'Inconnues', actions: [{ path: 'brief.md', action: 'create' }] } } };
  const artifact = content => [{ path: 'brief.md', content }];
  assert.throws(() => assertRequiredArtifactContract(task, artifact('Décision\n- À décider.\nInconnues\n- Flux.')),
    { code: 'ARTIFACT_EVALUATION_ITEMS_MISSING' });
  assert.equal(assertRequiredArtifactContract(task, artifact('Décision\n- Flux : examen prévu.\nInconnues\n- Source absente.')), true);
});
test('評価の再試行には対象と不正なフィールドだけを伝える', () => {
  const task = { goal: 'brief.md を作成。互換性、空行の検証とエラー処理、重複を評価してください。「方針」の見出しを含めてください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","互換性を評価してください。","空行の検証とエラー処理を評価してください。","重複を評価してください。","「方針」の見出しを含めてください。"],"evaluation_items":["互換性","空行の検証とエラー処理","重複"],"quote_evidence":false,"artifact":{"headings":["方針"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const result = { artifact_evaluations: {
    互換性: { heading: '方針', assessment: '旧形式を確認する。', conclusion: '旧形式を維持する。' },
    '空行の検証とエラー処理': { heading: '方針', assessment: '短い', conclusion: '空行を除外する。', failure_handling: '移行を停止する。' },
    重複: { heading: '方針', assessment: '識別子を確認する。', conclusion: '重複時は拒否する。' },
  } };
  assert.throws(() => normalizeRequiredArtifactChanges(task, result), error =>
    error.code === 'ARTIFACT_EVALUATIONS_INVALID' && error.message.includes('空行の検証とエラー処理')
      && error.message.includes('assessment') && error.message.includes('failure_handling')
      && !error.message.includes('移行を停止する。'));
});

test('評価の重複と見出し不足は再試行用メッセージに不足項目を示す', () => {
  const task = { goal: 'brief.md を作成。 「方針」「復旧」の見出し。 互換性、データ、依存関係を評価してください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","「方針」「復旧」の見出し。","互換性を評価してください。","データを評価してください。","依存関係を評価してください。"],"evaluation_items":["互換性","データ","依存関係"],"quote_evidence":false,"artifact":{"headings":["方針","復旧"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const entry = criterion => ({ criterion, assessment: 'Concrete assessment', conclusion: 'Concrete conclusion', failure_handling: '' });
  const result = { artifact_evaluation_sections: { 方針: [entry('互換性'), entry('データ')], 復旧: [entry('互換性')] } };
  assert.throws(() => normalizeRequiredArtifactChanges(task, result), error =>
    error.code === 'ARTIFACT_EVALUATIONS_INVALID' && error.message.includes('依存関係') && error.duplicateCount === 1);
  assert.throws(() => normalizeRequiredArtifactChanges(task, { artifact_evaluation_sections: {
    方針: [entry('互換性'), entry('データ'), entry('依存関係')], 復旧: [],
  } }), error => error.code === 'ARTIFACT_EVALUATIONS_INVALID' && error.message.includes('復旧'));
});

test('構造化評価がある節は本文を重複生成せず、評価から箇条書きを組み立てる', () => {
  const task = { goal: 'brief.md を作成。互換性、依存関係、運用影響を評価してください。「方針」「復旧」「未確認事項」の見出しを含めてください。見出しごとに箇条書き1件。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","互換性を評価してください。","依存関係を評価してください。","運用影響を評価してください。","「方針」「復旧」「未確認事項」の見出しを含めてください。","見出しごとに箇条書き1件。"],"evaluation_items":["互換性","依存関係","運用影響"],"quote_evidence":false,"artifact":{"headings":["方針","復旧","未確認事項"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":1,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const result = { artifact_sections: { 方針: '', 復旧: '- 旧方式へ戻す。', 未確認事項: '- 実装資料は未提供。' },
    artifact_evaluations: {
      互換性: { heading: '方針', assessment: '対応端末を確認する。', conclusion: '非対応端末は旧方式を使う。' },
      依存関係: { heading: '方針', assessment: '認証基盤を確認する。', conclusion: '接続試験後に切り替える。' },
      運用影響: { heading: '方針', assessment: '担当者の対応を確認する。', conclusion: '窓口の手順を更新する。' },
    } };
  const content = normalizeRequiredArtifactChanges(task, result).file_changes[0].operations[0].lines.join('\n');
  assert.match(content, /方針\n- 互換性：対応端末を確認する。/u);
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md', content }]), true);
  assert.throws(() => normalizeRequiredArtifactChanges(task, { ...result,
    artifact_sections: { ...result.artifact_sections, 復旧: '' } }), { code: 'ARTIFACT_SECTION_EMPTY' });
});

test('全節を構造化評価で構成する場合は節本文なしでも全見出しの内容を要求する', () => {
  const task = { goal: 'brief.md を作成。互換性、依存関係、運用影響を評価してください。実装資料がないため未確認事項を記載。「方針」「復旧」「未確認事項」の見出しを含めてください。見出しごとに箇条書き1件。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","互換性を評価してください。","依存関係を評価してください。","運用影響を評価してください。","実装資料がないため未確認事項を記載。","「方針」「復旧」「未確認事項」の見出しを含めてください。","見出しごとに箇条書き1件。"],"evaluation_items":["互換性","依存関係","運用影響"],"quote_evidence":false,"artifact":{"headings":["方針","復旧","未確認事項"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":1,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"未確認事項","forbidden_paths":[]}} };
  const result = { artifact_unknowns: { heading: '未確認事項', missing_evidence: '実装資料は未提供。', unverified_detail: '対応端末は未確認。' },
    artifact_evaluations: {
      互換性: { heading: '方針', assessment: '対応端末を確認する。', conclusion: '非対応端末は旧方式を使う。' },
      依存関係: { heading: '方針', assessment: '認証基盤を確認する。', conclusion: '接続試験後に切り替える。' },
      運用影響: { heading: '復旧', assessment: '窓口の対応を確認する。', conclusion: '障害時は旧方式へ戻す。' },
    } };
  const content = normalizeRequiredArtifactChanges(task, result).file_changes[0].operations[0].lines.join('\n');
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md', content }]), true);
  assert.throws(() => normalizeRequiredArtifactChanges(task, { ...result, artifact_evaluations: {
    ...result.artifact_evaluations, 運用影響: { ...result.artifact_evaluations.運用影響, heading: '方針' },
  } }), { code: 'ARTIFACT_EVALUATION_HEADING_MISSING' });
});

test('見出し別評価は全項目を一度ずつ含み各節を空にできない', () => {
  const task = { goal: 'brief.md を作成。互換性、依存関係、運用影響を評価してください。実装資料がないため未確認事項を記載。「方針」「復旧」「未確認事項」の見出しを含めてください。見出しごとに箇条書き1件。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","互換性を評価してください。","依存関係を評価してください。","運用影響を評価してください。","実装資料がないため未確認事項を記載。","「方針」「復旧」「未確認事項」の見出しを含めてください。","見出しごとに箇条書き1件。"],"evaluation_items":["互換性","依存関係","運用影響"],"quote_evidence":false,"artifact":{"headings":["方針","復旧","未確認事項"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":1,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"未確認事項","forbidden_paths":[]}} };
  const entry = (criterion, assessment, conclusion) => ({ criterion, assessment, conclusion, failure_handling: '' });
  const result = { artifact_unknowns: { heading: '未確認事項', missing_evidence: '実装資料は未提供。', unverified_detail: '対応端末は未確認。' },
    artifact_evaluation_sections: {
      方針: [entry('互換性', '対応端末を確認する。', '非対応端末は旧方式を使う。'),
        entry('依存関係', '認証基盤を確認する。', '接続試験後に切り替える。')],
      復旧: [entry('運用影響', '窓口の対応を確認する。', '障害時は旧方式へ戻す。')],
    } };
  const content = normalizeRequiredArtifactChanges(task, result).file_changes[0].operations[0].lines.join('\n');
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md', content }]), true);
  assert.throws(() => normalizeRequiredArtifactChanges(task, { ...result, artifact_evaluation_sections: {
    ...result.artifact_evaluation_sections, 復旧: [result.artifact_evaluation_sections.方針[0]],
  } }), { code: 'ARTIFACT_EVALUATIONS_INVALID', expectedCount: 3, actualCount: 3, duplicateCount: 1 });
});

test('構造化成果物の本文に明示評価項目を含める', () => {
  const task = { interpretation: { evaluation_items: ['Alpha', 'Beta'], artifact: {
    headings: ['Body', 'Notes'], unknowns_heading: 'Notes', actions: [{ path: 'brief.md', action: 'create' }] } } };
  const content = 'Body\n- Alpha: inspect. Beta: compare.\nNotes\n- Evidence pending.';
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md', content }]), true);
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'brief.md', content: content.replace('Beta: compare.', '') }]),
    { code: 'ARTIFACT_EVALUATION_ITEMS_MISSING' });
});
test('英語の明示評価対象は本文の列挙や見出しだけでは満たさない', () => {
  const task = { interpretation: { evaluation_items: ['État'], artifact: {
    headings: ['Décision'], actions: [{ path: 'brief.md', action: 'create' }] } } };
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md', content: 'Décision\n- État : à examiner.' }]), true);
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'brief.md', content: 'Décision\n```\nÉtat\n```' }]),
    { code: 'ARTIFACT_EVALUATION_ITEMS_MISSING' });
});
test('英語の構造化評価は対象別の記述と失敗時の処理を要求する', () => {
  const task = { interpretation: { evaluation_items: ['État', 'Flux'], failure_handling_items: ['Flux'],
    artifact: { headings: ['Décision', 'Suite'], independent_headings: ['Suite'], actions: [{ path: 'brief.md', action: 'create' }] } } };
  const result = { artifact_sections: { Suite: '- Examiner les résultats.' }, artifact_evaluations: {
    État: { heading: 'Décision', assessment: 'Examiner les données.', conclusion: 'Conserver les données.' },
    Flux: { heading: 'Décision', assessment: 'Examiner le flux.', conclusion: 'Reporter le changement.' },
  } };
  assert.throws(() => normalizeRequiredArtifactChanges(task, result), { code: 'ARTIFACT_EVALUATIONS_INVALID' });
  result.artifact_evaluations.Flux.failure_handling = 'Conserver le flux précédent.';
  assert.match(normalizeRequiredArtifactChanges(task, result).file_changes[0].operations[0].lines.join('\n'), /Conserver le flux précédent/u);
});
test('個別評価文を指定節の同じ箇条書きへ組み込み、不正な配置や改行を拒否する', () => {
  const task = { goal: 'brief.md を作成。互換性、依存関係、運用影響を評価してください。「方針」「復旧」「未確認事項」の見出しを含めてください。見出しごとに箇条書き1件。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","互換性を評価してください。","依存関係を評価してください。","運用影響を評価してください。","「方針」「復旧」「未確認事項」の見出しを含めてください。","見出しごとに箇条書き1件。"],"evaluation_items":["互換性","依存関係","運用影響"],"quote_evidence":false,"artifact":{"headings":["方針","復旧","未確認事項"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":1,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const result = { artifact_sections: { 方針: '- 段階移行する。', 復旧: '- 旧方式へ戻す。', 未確認事項: '- 実装資料は未提供。' },
    artifact_evaluations: { 互換性: { heading: '方針', assessment: '対応端末を確認する。', conclusion: '非対応端末は旧方式を使う。' },
      依存関係: { heading: '方針', assessment: '認証基盤を確認する。', conclusion: '接続試験後に切り替える。' },
      運用影響: { heading: '復旧', assessment: '担当者の対応を確認する。', conclusion: '窓口の手順を更新する。旧方式へ戻す。' } } };
  const normalized = normalizeRequiredArtifactChanges(task, result);
  const content = normalized.file_changes[0].operations[0].lines.join('\n');
  assert.match(content, /- 段階移行する。 互換性：対応端末を確認する。 非対応端末は旧方式を使う。 依存関係：認証基盤を確認する。/u);
  assert.match(content, /運用影響：担当者の対応を確認する。/u);
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md', content }]), true);
  for (const invalid of [{ heading: '未確認事項', assessment: '仕様を確認する。' },
    { heading: '方針', assessment: '確認する。\n- 別の項目' }]) {
    assert.throws(() => normalizeRequiredArtifactChanges(task, { ...result,
      artifact_evaluations: { ...result.artifact_evaluations, 互換性: invalid } }), { code: 'ARTIFACT_EVALUATIONS_INVALID' });
  }
  assert.throws(() => normalizeRequiredArtifactChanges(task, { ...result, artifact_evaluations: {
    ...result.artifact_evaluations, 互換性: { heading: '方針', assessment: '同じ評価内容を記載する。', conclusion: '旧方式を保持する。' },
    依存関係: { heading: '復旧', assessment: '同じ評価内容を記載する。', conclusion: '接続を確認する。' },
  } }), { code: 'ARTIFACT_EVALUATION_DUPLICATE' });
});

test('明示したエラー処理の失敗時方針を成果物へ反映する', () => {
  const task = { goal: 'brief.md を作成。互換性、空行の検証とエラー処理、重複を評価してください。「方針」「未確認事項」の見出しを含めてください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","互換性を評価してください。","空行の検証とエラー処理を評価してください。","重複を評価してください。","「方針」「未確認事項」の見出しを含めてください。"],"evaluation_items":["互換性","空行の検証とエラー処理","重複"],"failure_handling_items":["空行の検証とエラー処理"],"quote_evidence":false,"artifact":{"headings":["方針","未確認事項"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const item = '空行の検証とエラー処理';
  const result = { artifact_sections: { 方針: '- 段階的に移行する。', 未確認事項: '- 資料は未提供。' },
    artifact_evaluations: {
      互換性: { heading: '方針', assessment: '既存形式の読み込みを確認する。', conclusion: '旧形式を引き続き受け付ける。' },
      [item]: { heading: '方針', assessment: '空白だけの行を検出する。', conclusion: '空行は除外して記録する。' },
      重複: { heading: '方針', assessment: '識別子を照合する。', conclusion: '重複時は入力を拒否する。' },
    } };
  assert.throws(() => normalizeRequiredArtifactChanges(task, result), { code: 'ARTIFACT_EVALUATIONS_INVALID' });
  result.artifact_evaluations[item].failure_handling = '空行を除外して件数を記録する。';
  const content = normalizeRequiredArtifactChanges(task, result).file_changes[0].operations[0].lines.join('\n');
  assert.match(content, /空白だけの行を検出する。 空行は除外して記録する。 空行を除外して件数を記録する。/u);
});

test('構造化指定された失敗時の方針を保持する', () => {
  const task = { goal: 'brief.md を作成。互換性、空行の検証とエラー処理、重複を評価してください。「方針」「未確認事項」の見出しを含めてください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","互換性を評価してください。","空行の検証とエラー処理を評価してください。","重複を評価してください。","「方針」「未確認事項」の見出しを含めてください。"],"evaluation_items":["互換性","空行の検証とエラー処理","重複"],"failure_handling_items":["空行の検証とエラー処理"],"quote_evidence":false,"artifact":{"headings":["方針","未確認事項"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const result = { artifact_sections: { 方針: '- 移行を検討する。', 未確認事項: '- 資料は未提供。' },
    artifact_evaluations: {
      互換性: { heading: '方針', assessment: '既存形式を確認する。', conclusion: '旧形式を引き続き受け付ける。' },
      '空行の検証とエラー処理': { heading: '方針', assessment: '空白行を検出する。', conclusion: '空行は入力から除外する。',
        failure_handling: '空行の検証とラー処理: 空行を除外して件数を記録する。' },
      重複: { heading: '方針', assessment: '識別子を照合する。', conclusion: '重複時は入力を拒否する。' },
    } };
  const content = normalizeRequiredArtifactChanges(task, result).file_changes[0].operations[0].lines.join('\n');
  assert.match(content, /空行の検証とエラー処理：空白行を検出する。 空行は入力から除外する。 空行の検証とラー処理: 空行を除外して件数を記録する。/u);
});

test('実装資料がないと明示された計画の未確認節を事実として断定した成果物は拒否する', () => {
  const task = { interpretation: { artifact: { headings: ['Plan', 'Unknown'], unknowns_heading: 'Unknown',
    actions: [{ path: 'brief.md', action: 'create' }] } } };
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'brief.md', content: 'Plan\n- Proceed.\nUnknown' }]),
    { code: 'ARTIFACT_UNCERTAINTY_MISSING' });
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md', content: 'Plan\n- Proceed.\nUnknown\n- Evidence absent.' }]), true);
});
test('成果物パスの大小文字が異なるファイルを要求された成果物として認めない', () => {
  const task = { goal: 'Create docs/Report.md.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create docs/Report.md."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"docs/Report.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'docs/report.md', content: 'example' }]),
    { code: 'ARTIFACT_PATH_MISSING' });
  assert.throws(() => assertRequiredArtifactChanges(task, [{ path: 'docs/report.md', action: 'create' }]),
    { code: 'ARTIFACT_PATH_MISSING' });
  assert.throws(() => assertRequiredArtifactChanges({ goal: 'Do not modify README.md.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Do not modify README.md."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":["README.md"]}} },
    [{ path: 'readme.md', action: 'modify' }]), { code: 'ARTIFACT_ACTION_FORBIDDEN' });
});

test('コードフェンス内の見出しや箇条書きを成果物の構造として数えない', () => {
  const task = { goal: 'Create brief.md with headings "Scope" and "Risks" in this order.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md with headings \"Scope\" and \"Risks\" in this order.","Put exactly one bullet under each heading."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope","Risks"],"require_order":true,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":1,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}},
    constraints: ['Put exactly one bullet under each heading.'] };
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: '```md\n# Scope\n- example\n# Risks\n- example\n```' }]),
  { code: 'ARTIFACT_HEADINGS_MISSING' });
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: '# Scope\n~~~text\n- example\n~~~\n# Risks\n- actual' }]),
  { code: 'ARTIFACT_SECTION_BULLET_COUNT_INVALID' });
});

test('成果物の正規化はコード例の見出しや本文を変更しない', () => {
  const task = { goal: 'Create brief.md with headings "Scope" and "Risks" in this order.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md with headings \"Scope\" and \"Risks\" in this order.","Put exactly one bullet under each heading."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope","Risks"],"require_order":true,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":1,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}},
    constraints: ['Put exactly one bullet under each heading.'] };
  const lines = ['# Scope', '```md', '# Riskz', '- example', '```', 'actual scope', '# Risks', 'actual risk'];
  const normalized = normalizeRequiredArtifactChanges(task, { file_changes: [
    { path: 'brief.md', action: 'create', operations: [{ op: 'insert', count: 0, lines }] },
  ] });
  assert.deepEqual(normalized.file_changes[0].operations[0].lines,
    ['# Scope', '```md', '# Riskz', '- example', '```', '- actual scope', '# Risks', '- actual risk']);
});
import assert from 'node:assert/strict';
import { getRequiredArtifactHeadings, assertRequiredArtifactHeadings, assertRequiredArtifactChanges,
  normalizeRequiredArtifactChanges } from '../../src/domain/workspace-artifact-contract.js';
import { getRequiredArtifactContract, assertRequiredArtifactContract } from '../../src/domain/workspace-artifact-contract.js';

test('未確認事項は不足資料と未確認対象から一つの箇条書きを構成する', () => {
  const task = { goal: 'brief.md を作成。実装資料がないため仮定と未確認事項を記載してください。「方針」「仮定と未確認事項」の見出しを含めてください。見出しごとに箇条書き1件。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","実装資料がないため仮定と未確認事項を記載してください。","「方針」「仮定と未確認事項」の見出しを含めてください。","見出しごとに箇条書き1件。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["方針","仮定と未確認事項"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":1,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"仮定と未確認事項","forbidden_paths":[]}} };
  const result = { artifact_sections: { 方針: '- 段階的に移行する。' },
    artifact_unknowns: { heading: '仮定と未確認事項', missing_evidence: '実装資料は未提供。', unverified_detail: '端末の対応状況は未確認。' } };
  const content = normalizeRequiredArtifactChanges(task, result).file_changes[0].operations[0].lines.join('\n');
  assert.match(content, /- 実装資料は未提供。 端末の対応状況は未確認。/u);
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md', content }]), true);
  assert.throws(() => normalizeRequiredArtifactChanges(task, { ...result, artifact_unknowns: {
    ...result.artifact_unknowns, unverified_detail: '' } }), { code: 'ARTIFACT_UNCERTAINTY_INVALID' });
});

test('structured evaluations require a conclusion and include it in the artifact', () => {
  const task = { goal: 'brief.md を作成。互換性、既存データ、依存関係を評価してください。「方針」「未確定事項」の見出しを含めてください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","互換性を評価してください。","既存データを評価してください。","依存関係を評価してください。","「方針」「未確定事項」の見出しを含めてください。"],"evaluation_items":["互換性","既存データ","依存関係"],"quote_evidence":false,"artifact":{"headings":["方針","未確定事項"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  const evaluations = {
    互換性: { heading: '方針', assessment: '旧形式の読み取りを確認する。', conclusion: '旧形式を移行期間中は受け付ける。' },
    既存データ: { heading: '方針', assessment: '既存識別子の対応を確認する。', conclusion: '識別子を維持して鍵を追加する。' },
    依存関係: { heading: '方針', assessment: '外部サービスの接続を確認する。', conclusion: '接続先の選定には構成情報が必要。' },
  };
  const result = { artifact_sections: { 方針: '- 段階的に移行する。', 未確定事項: '- 実装資料は未提供。' },
    artifact_evaluations: evaluations };
  const incomplete = structuredClone(result);
  delete incomplete.artifact_evaluations.依存関係.conclusion;
  assert.throws(() => normalizeRequiredArtifactChanges(task, incomplete), { code: 'ARTIFACT_EVALUATIONS_INVALID' });
  const content = normalizeRequiredArtifactChanges(task, result).file_changes[0].operations[0].lines.join('\n');
  assert.match(content, /接続先の選定には構成情報が必要/u);
});
import { createRequiredArtifactEvidence } from '../../src/domain/workspace-artifact-contract.js';
import { mentionsExactArtifactPath } from '../../src/domain/workspace-artifact-contract.js';

test('日本語の見出しごとの箇条書き数を文書全体の数に誤認しない', () => {
  for (const instruction of ['見出しごとに箇条書き1件', '各見出しに箇条書きを1件', '各見出しの下に箇条書きを1件']) {
    const task = { goal: 'brief.md を作成してください。「範囲」「復旧」の見出しをこの順で含めてください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成してください。","「範囲」「復旧」の見出しをこの順で含めてください。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["範囲","復旧"],"require_order":true,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}}, constraints: [instruction] };
    task.interpretation.artifact.bullets_per_heading = 1;
    const contract = getRequiredArtifactContract(task);
    assert.equal(contract.bulletsPerHeading, 1, instruction);
    assert.equal(contract.bulletCount, 0, instruction);
    assert.doesNotThrow(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
      content: '# 範囲\n- 対象\n# 復旧\n- 旧方式へ戻す。' }]));
    assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
      content: '# 範囲\n- 対象\n- 追加\n# 復旧\n- 旧方式へ戻す。' }]), { code: 'ARTIFACT_SECTION_BULLET_COUNT_INVALID' });
  }
  assert.equal(getRequiredArtifactContract({ goal: 'brief.md に箇条書き2件を記載してください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md に箇条書き2件を記載してください。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":2,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} }).bulletCount, 2);
});

test('日本語のファイル名に続くファイル作成の指示を成果物として認識する', () => {
  const contract = getRequiredArtifactContract({ goal: '移行計画書 migration-brief.md ファイルを作成してください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["移行計画書 migration-brief.md ファイルを作成してください。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"migration-brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} });
  assert.deepEqual(contract.pathActions, [{ path: 'migration-brief.md', action: 'create' }]);
});

test('見出しの項番号で指定された提案ラベルを他の節に要求しない', () => {
  const task = { goal: 'brief.md を作成。「互換性」「検証」「未確認事項」の見出しをこの順で含める。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["brief.md を作成。","「互換性」「検証」「未確認事項」の見出しをこの順で含める。","第1〜第2項の箇条書きの冒頭に「提案:」を付ける。","各見出しの下に1件の箇条書きを置く。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["互換性","検証","未確認事項"],"require_order":true,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":1,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}},
    constraints: ['第1〜第2項の箇条書きの冒頭に「提案:」を付ける。', '各見出しの下に1件の箇条書きを置く。'] };
  assert.deepEqual(getRequiredArtifactContract(task).bulletLabels, []);
  assert.doesNotThrow(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: '互換性\n- 提案: 対応\n検証\n- 提案: 確認\n未確認事項\n- 資料なし' }]));
});

test('証拠中の独立したパスを認識し拡張されたパスは拒否する', () => {
  const path = 'discount_pricing.py';
  assert.equal(mentionsExactArtifactPath('「discount_pricing.py」の内容を確認した。', path), true);
  assert.equal(mentionsExactArtifactPath('File `discount_pricing.py` was inspected.', path), true);
  assert.equal(mentionsExactArtifactPath('Fichier « discount_pricing.py » vérifié.', path), true);
  for (const other of ['other/discount_pricing.py', 'discount_pricing.py.bak',
    'discount_pricing.pyc', 'discount_pricing.py/child', 'prefix_discount_pricing.py', 'discount_pricing.pyのコピー']) {
    assert.equal(mentionsExactArtifactPath(other, path), false, other);
  }
});

test('修正と新規作成の両方を明示した依頼の操作を区別する', () => {
  const task = { goal: 'Fix discount-pricing.py and add test_discount_pricing.py with a regression assertion.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Fix discount-pricing.py and add test_discount_pricing.py with a regression assertion."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"discount-pricing.py","action":"modify"},{"path":"test_discount_pricing.py","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  assert.deepEqual(getRequiredArtifactContract(task).pathActions, [
    { path: 'discount-pricing.py', action: 'modify' }, { path: 'test_discount_pricing.py', action: 'create' },
  ]);
  assert.equal(assertRequiredArtifactChanges(task, [
    { path: 'discount-pricing.py', action: 'modify' }, { path: 'test_discount_pricing.py', action: 'create' },
  ]), true);
  assert.throws(() => assertRequiredArtifactChanges(task, [{ path: 'test_discount_pricing.py', action: 'create' }]), { code: 'ARTIFACT_CHANGE_COUNT_INVALID' });
});

test('required artifact change diagnostics distinguish count mismatches from duplicate paths without exposing paths', () => {
  const task = { goal: 'Create a.md and b.md.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create a.md and b.md."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"a.md","action":"create"},{"path":"b.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  assert.throws(() => assertRequiredArtifactChanges(task, [{ path: 'a.md', action: 'create' }]), (error) => {
    assert.equal(error.code, 'ARTIFACT_CHANGE_COUNT_INVALID');
    assert.equal(error.expectedCount, 2);
    assert.equal(error.actualCount, 1);
    return true;
  });
  assert.throws(() => assertRequiredArtifactChanges(task, [
    { path: 'a.md', action: 'create' }, { path: 'a.md', action: 'create' },
  ]), (error) => {
    assert.equal(error.code, 'ARTIFACT_CHANGE_DUPLICATE_PATH');
    assert.equal(error.duplicateCount, 1);
    return true;
  });
});

test('extracts only explicitly named artifact headings and recognizes requested order', () => {
  assert.deepEqual(getRequiredArtifactHeadings({
    goal: 'Create brief.md with the exact headings 「Scope」「Risks」「Recovery」 in this order.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md with the exact headings 「Scope」「Risks」「Recovery」 in this order.","Preserve all three headings exactly."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope","Risks","Recovery"],"require_order":true,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}},
    constraints: ['Preserve all three headings exactly.'],
  }), { headings: ['Scope', 'Risks', 'Recovery'], requireOrder: true });
  assert.deepEqual(getRequiredArtifactHeadings({ goal: 'Use the headings "背景", "判断", and "対応" in this order.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Use the headings \"背景\", \"判断\", and \"対応\" in this order."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["背景","判断","対応"],"require_order":true,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} }),
    { headings: ['背景', '判断', '対応'], requireOrder: true });
  assert.deepEqual(getRequiredArtifactHeadings({ goal: 'Use the quoted words "Scope" and "Risks" in the answer.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Use the quoted words \"Scope\" and \"Risks\" in the answer."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} }),
    { headings: [], requireOrder: false });
});

test('rejects missing required headings before workspace commit and accepts a complete artifact', () => {
  const task = { goal: 'Create brief.md with the exact headings "Scope", "Risks", and "Recovery" in this order.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md with the exact headings \"Scope\", \"Risks\", and \"Recovery\" in this order."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope","Risks","Recovery"],"require_order":true,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  assert.throws(() => assertRequiredArtifactHeadings(task, [{ path: 'brief.md', content: '# Scope\nText.\n# Recovery\nRollback.' }]),
    /Risks/u);
  assert.equal(assertRequiredArtifactHeadings(task, [{ path: 'brief.md', content: '# Scope\nText.\n# Risks\nRisk.\n# Recovery\nRollback.' }]), true);
});

test('enforces order only when the task explicitly requests it and requires all headings in one artifact', () => {
  assert.throws(() => assertRequiredArtifactHeadings({ goal: 'Use the headings "Scope" and "Risks" in this order.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Use the headings \"Scope\" and \"Risks\" in this order."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope","Risks"],"require_order":true,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} }, [
    { path: 'a.md', content: '# Risks\nRisk.\n# Scope\nScope.' },
  ]), /order/u);
  assert.throws(() => assertRequiredArtifactHeadings({ goal: 'Include headings "Scope" and "Risks".', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Include headings \"Scope\" and \"Risks\"."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope","Risks"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} }, [
    { path: 'a.md', content: '# Scope\nScope.' }, { path: 'b.md', content: '# Risks\nRisk.' },
  ]), /same artifact|missing/u);
  assert.equal(assertRequiredArtifactHeadings({ goal: 'Use the words "Scope" and "Risks".', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Use the words \"Scope\" and \"Risks\"."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} }, [
    { path: 'a.md', content: '# Risks\nRisk.\n# Scope\nScope.' },
  ]), true);
});

test('extracts explicit line and bullet-label limits and rejects invalid content before apply', () => {
  const task = { goal: 'Create report.md with at most 4 lines. Prefix every bullet with "Finding:" or "Action:".', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create report.md with at most 4 lines.","Prefix every bullet with \"Finding:\" or \"Action:\"."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":4,"bullet_labels":["Finding:","Action:"],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"report.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  assert.deepEqual(getRequiredArtifactContract(task), { headings: [], requireOrder: false, maxLines: 4,
    bulletLabels: ['Finding:', 'Action:'], bulletCount: 0, bulletsPerHeading: 0, paths: ['report.md'], pathActions: [{ path: 'report.md', action: 'create' }] });
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'report.md',
    content: '- Finding: one\n- Unlabeled item' }]), { code: 'ARTIFACT_BULLET_LABEL_INVALID' });
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'report.md',
    content: '- Finding: one\n- Action: two\n- Finding: three\n- Action: four\n- Finding: five' }]),
  { code: 'ARTIFACT_LINE_LIMIT_EXCEEDED' });
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'report.md',
    content: '- Finding: one\n- Action: two' }]), true);
});

test('enforces an explicitly requested bullet count', () => {
  const task = { goal: 'Create notes.md with exactly 2 bullets.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create notes.md with exactly 2 bullets."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":2,"bullets_per_heading":0,"actions":[{"path":"notes.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  assert.equal(getRequiredArtifactContract(task).bulletCount, 2);
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'notes.md', content: '- one\n- two\n- three' }]),
    { code: 'ARTIFACT_BULLET_COUNT_INVALID' });
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'notes.md', content: '- one\n- two' }]), true);
});

test('normalizes a unique one-character heading typo and formats one bullet under each requested heading', () => {
  const task = { goal: 'Create brief.md with the exact headings "Scope" and "Risks" in this order.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md with the exact headings \"Scope\" and \"Risks\" in this order.","Put exactly one bullet under each heading, in this order."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope","Risks"],"require_order":true,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":1,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}},
    constraints: ['Put exactly one bullet under each heading, in this order.'] };
  const candidate = { file_changes: [{ path: 'brief.md', action: 'create', operations: [{ op: 'insert', count: 0,
    lines: ['# Scop', 'Defined scope.', '# Risk', 'One risk.'] }] }] };
  const normalized = normalizeRequiredArtifactChanges(task, candidate);
  assert.deepEqual(normalized.file_changes[0].operations[0].lines,
    ['# Scope', '- Defined scope.', '# Risks', '- One risk.']);
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: normalized.file_changes[0].operations[0].lines.join('\n') }]), true);
});

test('rejects multiple bullets under a heading and leaves multi-character heading errors unchanged', () => {
  const task = { goal: 'Create brief.md with the exact headings "Scope" and "Risks".', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md with the exact headings \"Scope\" and \"Risks\".","Put exactly one bullet under each heading."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope","Risks"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":1,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}},
    constraints: ['Put exactly one bullet under each heading.'] };
  assert.equal(getRequiredArtifactContract(task).bulletsPerHeading, 1);
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: '# Scope\n- first\n- second\n# Risks\n- one' }]), { code: 'ARTIFACT_SECTION_BULLET_COUNT_INVALID' });
  const candidate = { file_changes: [{ path: 'brief.md', action: 'create', operations: [{ op: 'insert', count: 0,
    lines: ['# Scope', '# Rzxx', 'text'] }] }] };
  assert.deepEqual(normalizeRequiredArtifactChanges(task, candidate).file_changes[0].operations[0].lines,
    ['# Scope', '# Rzxx', 'text']);
});

test('converts exact artifact section objects into the same validated create diff shape', () => {
  const task = { goal: 'Create brief.md with the headings "Scope" and "Risks".', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md with the headings \"Scope\" and \"Risks\".","Use exactly the two headings, in order, with one bullet under each.","Keep the file within 4 lines."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope","Risks"],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}},
    constraints: ['Use exactly the two headings, in order, with one bullet under each. Keep the file within 4 lines.'] };
  const proposal = { commands: [], status: 'completed', role_text: 'Created the brief.', result: 'Prepared two sections.',
    artifact_sections: { Scope: '- Known scope', Risks: '- Unknown condition' } };
  const converted = normalizeRequiredArtifactChanges(task, proposal);
  assert.equal(converted.artifact_sections, undefined);
  assert.deepEqual(converted.file_changes, [{ path: 'brief.md', action: 'create',
    base_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    operations: [{ op: 'insert', count: 0, lines: ['Scope', '- Known scope', 'Risks', '- Unknown condition'] }] }]);
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: converted.file_changes[0].operations[0].lines.join('\n') }]), true);
  assert.throws(() => normalizeRequiredArtifactChanges(task, { ...proposal,
    artifact_sections: { Scope: '- Known scope' } }), { code: 'ARTIFACT_SECTIONS_MISSING' });
});

test('extracts explicitly requested artifact paths and rejects a missing deliverable', () => {
  const task = { goal: 'Create docs/summary.md and update src/result.json.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create docs/summary.md and update src/result.json."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"docs/summary.md","action":"create"},{"path":"src/result.json","action":"modify"}],"unknowns_heading":"","forbidden_paths":[]}} };
  assert.deepEqual(getRequiredArtifactContract(task).paths, ['docs/summary.md', 'src/result.json']);
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'docs/summary.md', content: 'ok' }]),
    { code: 'ARTIFACT_PATH_MISSING' });
  assert.equal(assertRequiredArtifactContract(task, [
    { path: 'docs/summary.md', content: 'ok' }, { path: 'src/result.json', content: '{}' },
  ]), true);
  assert.deepEqual(getRequiredArtifactContract(task).pathActions, [
    { path: 'docs/summary.md', action: 'create' }, { path: 'src/result.json', action: 'modify' },
  ]);
  assert.throws(() => assertRequiredArtifactChanges(task, [
    { path: 'docs/summary.md', action: 'modify' }, { path: 'src/result.json', action: 'modify' },
  ]), { code: 'ARTIFACT_ACTION_INVALID' });
  assert.throws(() => assertRequiredArtifactChanges(task, [
    { path: 'docs/summary.md', action: 'create' }, { path: 'src/result.json', action: 'modify' }, { path: 'extra.txt', action: 'create' },
  ]), { code: 'ARTIFACT_CHANGE_COUNT_INVALID' });
  assert.equal(assertRequiredArtifactChanges(task, [
    { path: 'docs/summary.md', action: 'create' }, { path: 'src/result.json', action: 'modify' },
  ]), true);
});

test('distinguishes referenced input files from explicitly requested output operations', () => {
  assert.deepEqual(getRequiredArtifactContract({
    goal: 'Create docs/summary.md using docs/source.md as a reference.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create docs/summary.md using docs/source.md as a reference."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"docs/summary.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}},
  }).pathActions, [{ path: 'docs/summary.md', action: 'create' }]);
  assert.deepEqual(getRequiredArtifactContract({
    goal: 'Read docs/source.md and create docs/summary.md.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Read docs/source.md and create docs/summary.md."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"docs/summary.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}},
  }).paths, ['docs/summary.md']);
  assert.deepEqual(getRequiredArtifactContract({
    goal: 'Update docs/a.md and docs/b.md.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Update docs/a.md and docs/b.md."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"docs/a.md","action":"modify"},{"path":"docs/b.md","action":"modify"}],"unknowns_heading":"","forbidden_paths":[]}},
  }).pathActions, [{ path: 'docs/a.md', action: 'modify' }, { path: 'docs/b.md', action: 'modify' }]);
  assert.deepEqual(getRequiredArtifactContract({
    goal: 'docs/summary.mdを作成し、docs/source.mdを参照する。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["docs/summary.mdを作成し、docs/source.mdを参照する。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"docs/summary.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}},
  }).pathActions, [{ path: 'docs/summary.md', action: 'create' }]);
  const restricted = { goal: 'Do not modify README.md; create answer.txt.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Do not modify README.md; create answer.txt."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"answer.txt","action":"create"}],"unknowns_heading":"","forbidden_paths":["README.md"]}} };
  assert.deepEqual(getRequiredArtifactContract(restricted).pathActions, [{ path: 'answer.txt', action: 'create' }]);
  assert.equal(assertRequiredArtifactChanges(restricted, [{ path: 'answer.txt', action: 'create' }]), true);
  assert.throws(() => assertRequiredArtifactChanges({ goal: 'Do not modify README.md.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Do not modify README.md."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":["README.md"]}} },
    [{ path: 'README.md', action: 'modify' }]), { code: 'ARTIFACT_ACTION_FORBIDDEN' });
  assert.deepEqual(getRequiredArtifactContract({
    goal: 'README.mdを変更しない。answer.txtを作成する。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["README.mdを変更しない。","answer.txtを作成する。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"answer.txt","action":"create"}],"unknowns_heading":"","forbidden_paths":["README.md"]}},
  }).pathActions, [{ path: 'answer.txt', action: 'create' }]);
  assert.throws(() => assertRequiredArtifactChanges({ goal: 'README.mdを変更しない。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["README.mdを変更しない。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":["README.md"]}} },
    [{ path: 'README.md', action: 'delete' }]), { code: 'ARTIFACT_ACTION_FORBIDDEN' });
  assert.equal(assertRequiredArtifactChanges({ goal: 'Do not delete README.md.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Do not delete README.md."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[],"forbidden_actions":[{"path":"README.md","action":"delete"}]}} },
    [{ path: 'README.md', action: 'modify' }]), true);
});

test('treats an explicitly deleted path as operation evidence rather than a required present artifact', () => {
  const task = { goal: 'Delete obsolete.md.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Delete obsolete.md."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"obsolete.md","action":"delete"}],"unknowns_heading":"","forbidden_paths":[]}} };
  assert.deepEqual(getRequiredArtifactContract(task).pathActions, [{ path: 'obsolete.md', action: 'delete' }]);
  assert.equal(assertRequiredArtifactContract(task, [], { excludedPaths: ['obsolete.md'] }), true);
  assert.deepEqual(createRequiredArtifactEvidence(task, [], { excludedPaths: ['obsolete.md'] }), []);
});

test('同じ成果物への矛盾する明示操作は変更の検証前に拒否する', () => {
  const task = { goal: 'Create report.md.', interpretation: { artifact: { actions: [{ path: 'report.md', action: 'create' }, { path: 'report.md', action: 'delete' }] } } };
  assert.throws(() => getRequiredArtifactContract(task), { code: 'ARTIFACT_ACTION_CONFLICT' });
  assert.throws(() => assertRequiredArtifactChanges(task, [{ path: 'report.md', action: 'create' }]),
    { code: 'ARTIFACT_ACTION_CONFLICT' });
  assert.deepEqual(getRequiredArtifactContract({ goal: 'Create report.md.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create report.md.","Create report.md."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"report.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}}, constraints: ['Create report.md.'] }).pathActions,
    [{ path: 'report.md', action: 'create' }]);
});

test('新規作成後の編集は一つの作成操作にまとめる', () => {
  const task = { goal: 'Create report.md. Update report.md with the findings.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create report.md.","Update report.md with the findings."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"report.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}} };
  assert.deepEqual(getRequiredArtifactContract(task).pathActions, [{ path: 'report.md', action: 'create' }]);
  assert.equal(assertRequiredArtifactChanges(task, [{ path: 'report.md', action: 'create' }]), true);
  assert.throws(() => assertRequiredArtifactChanges(task, [{ path: 'report.md', action: 'modify' }]),
    { code: 'ARTIFACT_ACTION_INVALID' });
});

test('見出し範囲を指定した箇条書きラベルを範囲内だけで検証する', () => {
  const task = { goal: 'Create brief.md with headings "Scope", "Risks", "Plan", and "Unknowns".', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create brief.md with headings \"Scope\", \"Risks\", \"Plan\", and \"Unknowns\".","Put exactly one bullet under each heading, in this order.","第1〜第3見出しの箇条書きの冒頭に「提案:」を付ける。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope","Risks","Plan","Unknowns"],"require_order":true,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":1,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[],"scoped_labels":[{"start":1,"end":3,"labels":["提案:"]}]}},
    constraints: ['Put exactly one bullet under each heading, in this order.', '第1〜第3見出しの箇条書きの冒頭に「提案:」を付ける。'] };
  const content = '# Scope\n- 提案: 範囲\n# Risks\n- 提案: リスク\n# Plan\n- 提案: 計画\n# Unknowns\n- 未確認';
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md', content }]), true);
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: content.replace('- 提案: リスク', '- リスク') }]), { code: 'ARTIFACT_BULLET_LABEL_INVALID' });
  assert.deepEqual(createRequiredArtifactEvidence(task, [{ path: 'brief.md', content }])
    .filter(({ criterionId }) => criterionId.startsWith('artifact-scoped-bullet-label'))
    .map(({ criterionId }) => criterionId), [
    'artifact-scoped-bullet-label-1-1', 'artifact-scoped-bullet-label-1-2', 'artifact-scoped-bullet-label-1-3',
  ]);
  const withExtraHeading = '# Scope\n- 提案: 範囲\n# Notes\n- 提案: 注記\n# Risks\n- 提案: リスク\n# Plan\n- 計画\n# Unknowns\n- 未確認';
  assert.equal(assertRequiredArtifactContract(task, [{ path: 'brief.md', content: withExtraHeading }]), true);
  assert.throws(() => assertRequiredArtifactContract(task, [{ path: 'brief.md',
    content: withExtraHeading.replace('- 提案: 注記', '- 注記') }]), { code: 'ARTIFACT_BULLET_LABEL_INVALID' });
});

test('creates one path-specific evidence record for every machine-checkable artifact criterion', () => {
  const task = { goal: 'Create docs/report.md with the exact headings "Scope" and "Risks" in this order and at most 4 lines.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Create docs/report.md with the exact headings \"Scope\" and \"Risks\" in this order and at most 4 lines.","Put exactly one bullet under each heading.","Prefix every bullet with \"Finding:\"."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":["Scope","Risks"],"require_order":true,"max_lines":4,"bullet_labels":["Finding:"],"bullet_count":0,"bullets_per_heading":1,"actions":[{"path":"docs/report.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}},
    constraints: ['Put exactly one bullet under each heading.', 'Prefix every bullet with "Finding:".'] };
  const records = createRequiredArtifactEvidence(task, [{ path: 'docs/report.md',
    content: '# Scope\n- Finding: bounded scope\n# Risks\n- Finding: no runtime claim' }]);
  assert.deepEqual(records.map(({ criterionId }) => criterionId), [
    'artifact-path-1', 'artifact-heading-1', 'artifact-heading-2', 'artifact-heading-order',
    'artifact-line-limit', 'artifact-bullet-labels', 'artifact-section-bullets-1', 'artifact-section-bullets-2',
  ]);
  assert.ok(records.every(({ evidence }) => evidence.includes('docs/report.md')));
  assert.match(records.find(({ criterionId }) => criterionId === 'artifact-heading-1').evidence, /"Scope".*line 1/u);
  assert.match(records.find(({ criterionId }) => criterionId === 'artifact-heading-order').evidence, /line 1.*line 3/u);
  assert.match(records.find(({ criterionId }) => criterionId === 'artifact-line-limit').evidence, /4 lines.*at most 4/u);
  assert.match(records.find(({ criterionId }) => criterionId === 'artifact-section-bullets-2').evidence, /Risks.*1 bullet/u);
});
import { checkArtifactQuoteEvidence } from '../../src/domain/workspace-artifact-contract.js';

test('明示された成果物引用だけを原本と照合し、捏造や不正形式を拒否する', () => {
  const artifacts = [{ path: 'brief.md', content: 'Original passage\nOther text' }];
  const quote = (path, text) => '[request-criterion-1] observation [[artifact-quote]] ' + JSON.stringify({ path, quote: text });
  assert.deepEqual(checkArtifactQuoteEvidence(['[request-criterion-1] checked'], artifacts), []);
  assert.deepEqual(checkArtifactQuoteEvidence([quote('brief.md', 'Original passage')], artifacts), []);
  for (const evidence of [quote('brief.md', 'Invented passage'), quote('other.md', 'Original passage'),
    quote('brief.md', ''), '[request-criterion-1] [[artifact-quote]] invalid']) {
    assert.equal(checkArtifactQuoteEvidence([evidence], artifacts).length, 1);
  }
});
