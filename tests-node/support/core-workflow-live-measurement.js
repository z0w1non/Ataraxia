const sha256Pattern = /^[a-f0-9]{64}$/u;

function roleList(value, label) {
  if (!Array.isArray(value) || value.some((role) => typeof role !== 'string' || !role.trim())) {
    throw new TypeError(`${label} must be an array of nonempty role IDs.`);
  }
  return [...value];
}

function exactRoles(actual, expected) {
  return actual.length === expected.length && actual.every((role, index) => role === expected[index]);
}

function summarize(name, rows) {
  const rawExact = rows.filter((row) => row.raw_exact).length;
  const normalizedExact = rows.filter((row) => row.normalized_exact).length;
  const executedExact = rows.filter((row) => row.executed_exact).length;
  const workflowCompleted = rows.filter((row) => row.workflow_complete).length;
  const answerChecked = rows.filter((row) => row.answer_valid !== null).length;
  const answerValid = rows.filter((row) => row.answer_valid === true).length;
  const successful = rows.filter((row) => row.successful).length;
  return { name, attempts: rows.length, raw_exact: rawExact, normalized_exact: normalizedExact, executed_exact: executedExact,
    workflow_completed: workflowCompleted, answer_checked: answerChecked, answer_valid: answerValid,
    successful, raw_exact_percent: rows.length ? Math.round(rawExact * 1000 / rows.length) / 10 : 0,
    normalized_exact_percent: rows.length ? Math.round(normalizedExact * 1000 / rows.length) / 10 : 0,
    successful_percent: rows.length ? Math.round(successful * 1000 / rows.length) / 10 : 0 };
}

function summarizeGroups(rows, field, valueOf = (row) => row[field]) {
  const groups = new Map();
  for (const row of rows) {
    const name = valueOf(row);
    groups.set(name, [...(groups.get(name) ?? []), row]);
  }
  return [...groups.keys()].sort((left, right) => left.localeCompare(right, 'en'))
    .map((name) => summarize(name, groups.get(name)));
}

export function createCoreWorkflowMeasurementArtifact({ benchmarkFile, benchmarkSha256, benchmark,
  modelName, modelSha256, koboldCppVersion = '', executableSha256, seed, generationSettings,
  warmupCount, createdUtc, elapsedMs, runs } = {}) {
  if (![benchmarkSha256, modelSha256, executableSha256].every((value) => sha256Pattern.test(value ?? ''))) {
    throw new TypeError('Core live measurement requires valid SHA-256 metadata.');
  }
  if (typeof benchmarkFile !== 'string' || !benchmarkFile.trim() || !sha256Pattern.test(benchmarkSha256)
      || !benchmark || benchmark.schema_version !== 1 || !Array.isArray(benchmark.cases)
      || typeof modelName !== 'string' || !modelName.trim() || !sha256Pattern.test(modelSha256)
      || !sha256Pattern.test(executableSha256)
      || !Number.isSafeInteger(seed) || seed < -1
      || !generationSettings || typeof generationSettings !== 'object' || Array.isArray(generationSettings)
      || !Number.isSafeInteger(warmupCount) || warmupCount < 0 || warmupCount > 85
      || typeof createdUtc !== 'string' || !Number.isFinite(Date.parse(createdUtc))
      || !Number.isSafeInteger(elapsedMs) || elapsedMs < 0
      || !Array.isArray(runs) || runs.length === 0) {
    throw new TypeError('Core live measurement metadata is invalid.');
  }
  const casesById = new Map();
  for (const item of benchmark.cases) {
    if (!item || typeof item.id !== 'string' || !item.id.trim() || casesById.has(item.id)
        || !Array.isArray(item.expected_roles) || item.expected_roles.some((role) => typeof role !== 'string')) {
      throw new TypeError('Core live measurement benchmark case is invalid.');
    }
    casesById.set(item.id, item);
  }
  const seenRepetitions = new Set();
  const measurements = runs.map((run) => {
    if (!run || typeof run.caseId !== 'string' || !casesById.has(run.caseId)) {
      throw new TypeError(`Core live measurement references an unknown benchmark case: ${run?.caseId ?? ''}`);
    }
    if (!Number.isSafeInteger(run.repetition) || run.repetition < 1) throw new TypeError('Core live measurement repetition is invalid.');
    const repetitionKey = `${run.caseId}\0${run.repetition}`;
    if (seenRepetitions.has(repetitionKey)) throw new TypeError(`Core live measurement has a duplicate repetition: ${run.caseId}/${run.repetition}`);
    seenRepetitions.add(repetitionKey);
    if (typeof run.workflowComplete !== 'boolean' || typeof run.responseText !== 'string'
        || !(run.answerValid === null || typeof run.answerValid === 'boolean')
        || !Number.isSafeInteger(run.elapsedMs) || run.elapsedMs < 0
        || (run.roleResults !== undefined && !Array.isArray(run.roleResults))
        || (run.workspaceArtifacts !== undefined && !Array.isArray(run.workspaceArtifacts))
        || (run.errorCode !== undefined && (typeof run.errorCode !== 'string' || !/^[A-Z0-9_-]{1,64}$/u.test(run.errorCode)))) {
      throw new TypeError(`Core live measurement result is invalid: ${run.caseId}/${run.repetition}`);
    }
    const rawRoles = roleList(run.rawRoles, 'Raw Core proposal');
    const normalizedRoles = roleList(run.normalizedRoles, 'Normalized workflow');
    const executedRoles = roleList(run.executedRoles, 'Executed workflow');
    const item = casesById.get(run.caseId);
    const expectedRoles = [...item.expected_roles];
    const rawExact = exactRoles(rawRoles, expectedRoles);
    const normalizedExact = exactRoles(normalizedRoles, expectedRoles);
    const internalRoles = new Set(['core', 'router', 'context_compressor', 'session_namer', 'reporter']);
    const executedWorkRoles = executedRoles.filter((role) => !internalRoles.has(role));
    const executedExact = exactRoles(executedWorkRoles, expectedRoles);
    const successful = rawExact && normalizedExact && executedExact && run.workflowComplete && run.answerValid !== false;
    return {
      id: item.id, repetition: run.repetition, split: item.split ?? 'unspecified',
      language: item.language ?? 'unspecified', intent: item.intent ?? 'unspecified',
      hint_mode: Array.isArray(item.hint_roles) && item.hint_roles.length ? 'hinted' : 'unhinted',
      goal: item.goal, expected_roles: expectedRoles,
      hint_roles: Array.isArray(item.hint_roles) ? [...item.hint_roles] : [],
      raw_proposal_roles: rawRoles, normalized_roles: normalizedRoles, executed_roles: executedRoles,
      executed_work_roles: executedWorkRoles, raw_exact: rawExact, normalized_exact: normalizedExact,
      executed_exact: executedExact,
      role_results: structuredClone(run.roleResults ?? []),
      verification: (run.roleResults ?? []).filter((entry) => entry?.role === 'verifier'),
      workspace_artifacts: structuredClone(run.workspaceArtifacts ?? []),
      workflow_complete: run.workflowComplete, response_text: run.responseText,
      answer_valid: run.answerValid, elapsed_ms: run.elapsedMs,
      ...(run.errorCode ? { error_code: run.errorCode } : {}), successful,
    };
  });
  const summary = summarize('all', measurements);
  return {
    result_schema_version: 1,
    created_utc: createdUtc,
    benchmark_file: benchmarkFile,
    benchmark_schema_version: benchmark.schema_version,
    benchmark_sha256: benchmarkSha256,
    model_name: modelName,
    model_sha256: modelSha256,
    koboldcpp_version: koboldCppVersion,
    koboldcpp_executable_sha256: executableSha256,
    seed,
    warmup_count: warmupCount,
    generation_settings: structuredClone(generationSettings),
    elapsed_ms: elapsedMs,
    summary: { ...summary, case_count: new Set(measurements.map(({ id }) => id)).size },
    by_split: summarizeGroups(measurements, 'split'),
    by_language: summarizeGroups(measurements, 'language'),
    by_intent: summarizeGroups(measurements, 'intent'),
    by_hint_mode: summarizeGroups(measurements, 'hint_mode'),
    measurements,
  };
}
