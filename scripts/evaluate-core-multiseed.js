import { readModelStorageDirectory } from './model-storage-directory.js';
import { createReadStream } from 'node:fs';
import { appendFile, open, readFile, realpath, stat } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { freemem } from 'node:os';
import { performance } from 'node:perf_hooks';
import path from 'node:path';
import { createPlatformBackgroundSpawn } from '../src/platform/background-process-spawn.js';
import { buildWindowsHiddenConsoleLauncher } from '../src/platform/windows-hidden-console-launcher-build.js';
import { createKoboldCppProcessPort } from '../src/platform/koboldcpp-process-port.js';
import { createKoboldCppPortOwnershipInspector } from '../src/platform/koboldcpp-port-ownership.js';
import { createKoboldCppChatTemplatePreparation } from '../src/platform/koboldcpp-chat-template.js';
import { createKoboldCppLaunchPlan } from '../src/domain/koboldcpp-launch.js';
import { createLlamaCppLaunchPlan } from '../src/domain/llama-cpp-launch.js';
import { estimateGpuOffloadBytes } from '../src/domain/local-execution-resources.js';
import { inspectModelStructure } from '../src/platform/model-structure-inspection.js';
import { createRoleExecutionApplication, coreGenerationConfig, resolveConfiguredCoreGeneration } from '../src/application/role-execution-application.js';
import { createWorkflowExecutionApplication } from '../src/application/workflow-execution-application.js';
import { createSessionTaskTemplate } from '../src/application/session-task-template.js';
import { loadCoreWorkflowCorpus } from '../tests-node/support/core-workflow-corpus.js';
import { collectRelativeModuleSpecifiers } from '../tests-node/test-infrastructure/source-dependency-audit.js';
import { fingerprintCoreSources, getInstalledCoreRoles, scoreCoreRoles, selectCoreCases, sha256, summarizeCoreTrials, parseEvaluationRoleTemperatures, withEvaluationRoleTemperatures } from './core-multiseed-cases.js';
import { compactCorePrompt, guidedCorePrompt, independentCorePrompt, answerBoundaryCorePrompt, demonstratedCorePrompt, expandedExamplesCorePrompt, bilingualExamplesCorePrompt } from './core-multiseed-prompt-candidate.js';
import { decisionCorePrompt, createDecisionSchema, convertCoreDecision } from './core-role-decision-experiment.js';
import { reviewCorePrompt, addCoreDraft } from './core-review-prompt-experiment.js';
import { coreGeneralCases } from './core-general-cases.js';
import { adaptiveHoldout } from './core-adaptive-final-holdout.js';
import { adaptiveValidationHoldout } from './core-adaptive-validation-holdout.js';
import { adaptiveChatHoldout } from './core-adaptive-chat-holdout.js';
import { adaptiveCriteriaHoldout } from './core-adaptive-criteria-holdout.js';
import { japaneseCorePrompt } from './core-japanese-prompt-experiment.js';
import { assessRolePrompt, orderRolesPrompt, roleAssessmentSchema, withCoreAssessmentContext, assertAssessedOrder } from './core-per-role-experiment.js';
import { outcomeCorePrompt, createOutcomeSchema, removeOutcomeNotes } from './core-outcome-prompt-experiment.js';
import { roleIdCorePrompt, createRoleIdSchema, expandRoleIds } from './core-role-id-experiment.js';
import { resolveEvaluationCatalogModel } from './core-evaluation-catalog.js';
import { coreWorkDesignCases } from './core-work-design-cases.js';
import { coreCoverageCases } from './core-coverage-cases.js';
import { coreReliabilityCases, scoreCoreDependencies } from './core-reliability-cases.js';
import { coverageReviewInstruction, needsCoverageReview, withCoverageDraft } from './core-coverage-review-experiment.js';
import { minimalPlanningPrompt } from './core-minimal-planning-prompt.js';
import { applyWorkGate, createWorkGateSchema, workGateInstruction } from './core-work-gate-experiment.js';
import { createDecisionFirstSchema } from './core-output-order-experiment.js';
import { boundaryExamples } from './core-boundary-examples-experiment.js';
import { createPositionPlanSchema, expandPositionPlan } from './core-position-plan-experiment.js';
import { withPreviousCorePurposes } from './core-legacy-catalog-experiment.js';
import { selectCoreConsensus } from './core-consensus-experiment.js';
import { retainSelectedWorkMode } from './core-mode-consistency-experiment.js';
import { extractOutcomesPrompt, outcomeExtractionSchema, withExtractedOutcomes } from './core-staged-outcomes-experiment.js';
import { outcomeMapInterpretationPrompt, outcomeMapSelectionPrompt, createOutcomeInterpretationSchema,
  createOutcomeMapSchema, assembleOutcomeMap } from './core-outcome-map-experiment.js';
import { evidenceBoundaryInstruction } from './core-evidence-boundary-experiment.js';
import { checkArtifactExecutionPlan } from './core-artifact-execution-experiment.js';
import { planOnlyPrompt, interpretationOnlySuffix, splitCoreSchemas, joinCoreContracts } from './core-split-contract-experiment.js';
import { omitCoreSummary, restoreCoreSummary } from '../src/domain/core-role-selection-schema.js';
import { groundCoreRoleSchema, readGroundedCoreRoles } from './core-grounded-roles-experiment.js';
import { decompositionInstruction, responsibilityInstruction } from './core-decomposition-prompt.js';
import { coreAnswerQualityCases, checkCoreAnswerFacts } from './core-answer-quality-cases.js';
import { directAnswerPurpose, directAnswerQualityInstruction as reporterQualityInstruction } from '../src/domain/direct-answer-instructions.js';
import { coreScenarioCases, scenarioScopeInstruction, scenarioCoreInstruction, scenarioPersonaInstruction, createScenarioNamedCharacterPrompt } from './core-scenario-cases.js';
import { directAnswerCharacterPrompt as scenarioCharacterPrompt } from '../src/domain/direct-answer-instructions.js';
import { bindCoreRoleSelectionSchema } from './core-catalog-schema-experiment.js';
import { coreHistoryCases, coreLongHistoryCases } from './core-history-cases.js';
import { corePrimaryCases } from './core-primary-cases.js';
import { createCoreSyntheticWorkspace, checkCoreSyntheticWorkspace } from './core-synthetic-workspace.js';
import { coreRoleplayFormatCases } from './core-roleplay-format-cases.js';
import { coreRoleplayOrderCases } from './core-roleplay-order-cases.js';
import { coreRoleplayOperationCases, checkRoleplayOperation } from './core-roleplay-operation-cases.js';
import { isAllowedEvaluationSeed } from './core-evaluation-seeds.js';
import { selectExperimentalRoute } from './core-calibrated-routing-experiment.js';
import { createEvaluationWindow } from './evaluation-deadline.js';

const root = process.env.MODELS_DIRECTORY ?? readModelStorageDirectory();
const models = {
  // ローカルに存在する MoE の固定指紋。派生モデルの結果は元モデルへ外挿しない。
  gemma26moe: ['Gemma-4/Abliterated/Huihui-gemma-4-26B-A4B-it-qat-q4_0-unquantized-abliterated-Q4_K.gguf', '4b4f9d4b448fca16230f08d50c18a95c81ecfaefede95d3bdfcf1880b4b620f5'],
  qwen30moe: ['Qwen/Qwen3-30B-A3B-ERP-v0.1-Q4_K_M.gguf', '4f3be78636fbe12398cc1206bc6e17a9c6147a571a0cb6f97531f452b1a94803'],
  gemma: ['Gemma-4/Base/gemma-4-12B-it-qat-UD-Q4_K_XL.gguf', 'cc9ff072e0a8203429ed854e6662c17a6c2bc1e5dca5b475dd4736caaacbc165'],
  qwen: ['Qwen/huihui-ai_Qwen3-14B-abliterated-Q4_K_M.gguf', 'd76889059a3bfab30bc565012a0184827ff2bdc10197f6babc24541b98451dbe'],
  huihui: ['Gemma-4/Abliterated/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-Q4_K.gguf', '8cfe39c96b966b2bc99d908315404914e9128fb35e134ca36f1a199507d6da6b'],
  llama: ['Llama/Llama-3-ELYZA-JP-8B-Heretic_Q8_0.gguf', 'b2f83f954c7d61c5fa14e25de9cb694603a895962805346fadaf4050c5091ac3'],
  mistral: ['Mistral-Nemo/Mistral-Nemo-Instruct-2407-Heretic.Q5_K_M.gguf', 'ee2f0c87a3e6f1395f9c6c147fd9653c96313a15bb8ddb79099cfeca1ec7f1d9'],
  gemma3: ['Gemma-3/gemma-3-12b-it-uncensored.Q5_K_M.gguf', '48c228cf8b92c7de4cb549dd60293674fa98c231c24eab5e7bffe7f3739ff00e'],
  e4b: ['Gemma-4/Base/gemma-4-E4B-it-Q4_K_M.gguf', 'dff0ffba4c90b4082d70214d53ce9504a28d4d8d998276dcb3b8881a656c742a'],
  qwen25: ['Qwen/Qwen2.5-14B-Instruct-Uncensored.Q4_K_M.gguf', '7b3d5476f48596ece50230e64b828a6f9ff236aa3e11ebb19a437019a5bf8c01'],
};
const args = process.argv.slice(2);
const resolveModel = name => Object.hasOwn(models, name) ? models[name] : resolveEvaluationCatalogModel(name);
if (process.platform !== 'win32' || process.arch !== 'x64' || args[0] !== '--run') {
  throw new Error('Windows x64 で --run と評価集合、登録済みモデル名を指定してください。');
}
const suite = args[1], names = args.slice(2);
const promptVariant = process.env.CORE_EVALUATION_PROMPT ?? 'baseline';
const retrySeedPolicy = process.env.CORE_EVALUATION_RETRY_SEED ?? 'advance';
if (!['advance', 'fixed'].includes(retrySeedPolicy)) throw new Error('Invalid retry seed policy.');

const generationPolicy = process.env.CORE_EVALUATION_GENERATION ?? 'product';
const answerReviewBatchSize = Number(process.env.CORE_EVALUATION_ANSWER_REVIEW_BATCH ?? 1);
if (!Number.isSafeInteger(answerReviewBatchSize) || answerReviewBatchSize < 1 || answerReviewBatchSize > 4) {
  throw new Error('Invalid answer review batch size.');
}
const useModelProfile = process.env.CORE_EVALUATION_MODEL_PROFILE === '1';
const evaluationTemperature = process.env.CORE_EVALUATION_TEMPERATURE === undefined ? null : Number(process.env.CORE_EVALUATION_TEMPERATURE);
if (evaluationTemperature !== null && (!Number.isFinite(evaluationTemperature) || evaluationTemperature < 0 || evaluationTemperature > 2)) {
  throw new Error('Invalid Core evaluation temperature.');
}
const reporterVariant = process.env.REPORTER_EVALUATION_VARIANT ?? (suite.startsWith('primary_') ? 'quality' : 'baseline');
const coreSchemaVariant = process.env.CORE_EVALUATION_SCHEMA ?? 'product';
const workspacePolicy = process.env.CORE_EVALUATION_SIMULATE_WORKSPACE === '1' ? 'synthetic' : 'forbidden';
if (workspacePolicy === 'synthetic' && !suite.startsWith('primary_')) throw new Error('Synthetic workspace requires a primary suite.');
if (!['product', 'catalog'].includes(coreSchemaVariant)) throw new Error('Invalid Core schema variant.');
if (!['baseline', 'quality', 'scoped', 'persona', 'character', 'named'].includes(reporterVariant)) throw new Error('Invalid reporter evaluation variant.');
const executeAnswers = suite.startsWith('answer_') || suite.startsWith('scenario_') || suite.startsWith('primary_') || suite.startsWith('history_') || ['adaptive_final', 'adaptive_validation', 'adaptive_chat', 'adaptive_criteria'].includes(suite);
if (!['product', 'configured', 'candidate', 'greedy'].includes(generationPolicy)) throw new Error('Invalid Core generation policy.');
  if (!['baseline', 'compact', 'guided', 'decision', 'reviewed', 'japanese', 'per_role', 'outcome', 'last_goal', 'catalog_only', 'independent', 'answer_boundary', 'demonstrated', 'expanded', 'bilingual', 'role_id', 'decomposition', 'responsibilities', 'scenario_scope', 'coverage_review', 'compact_ids', 'role_strings', 'minimal_product', 'work_gate', 'decision_first', 'boundary_examples', 'position_plan', 'legacy_catalog', 'legacy_verifier', 'consensus', 'roles_authoritative', 'staged_outcomes', 'split_contract', 'compact_summary', 'grounded_roles', 'grounded_roles_keep', 'outcome_map', 'evidence_boundary', 'artifact_execution'].includes(promptVariant)) throw new Error('Invalid Core prompt variant.');
const deadline = process.env.CORE_EVALUATION_DEADLINE_MS ? Number(process.env.CORE_EVALUATION_DEADLINE_MS) : null;
const maxCalls = process.env.CORE_EVALUATION_MAX_CALLS ? Number(process.env.CORE_EVALUATION_MAX_CALLS) : null;
const gpuLayers = process.env.CORE_EVALUATION_GPU_LAYERS === undefined ? -1 : Number(process.env.CORE_EVALUATION_GPU_LAYERS);
if (!Number.isSafeInteger(gpuLayers) || gpuLayers < -1 || gpuLayers > 999) throw new Error('Invalid GPU layer count.');
const secondaryName = process.env.CORE_EVALUATION_SECONDARY_MODEL ?? null;
const backend = process.env.CORE_EVALUATION_BACKEND ?? 'koboldcpp';
if (!['koboldcpp', 'llama-cpp'].includes(backend)) {
  throw new Error('Unsupported evaluation backend combination.');
}
const calibrationPath = process.env.CORE_EVALUATION_ROUTING_CALIBRATION ?? null;
const secondaryRoles = (process.env.CORE_EVALUATION_SECONDARY_ROLES ?? '').split(',').filter(Boolean);
const secondaryModes = (process.env.CORE_EVALUATION_SECONDARY_MODES ?? '').split(',').filter(Boolean);
const secondaryGpuLayers = process.env.CORE_EVALUATION_SECONDARY_GPU_LAYERS === undefined
  ? 0 : Number(process.env.CORE_EVALUATION_SECONDARY_GPU_LAYERS);
if ((calibrationPath && (!secondaryName || !suite.startsWith('primary_') || !path.isAbsolute(calibrationPath)))
    || (secondaryName && (!resolveModel(secondaryName) || names.length !== 1 || secondaryName === names[0] || !secondaryRoles.length))
    || (!secondaryName && (secondaryRoles.length || secondaryModes.length)) || new Set(secondaryRoles).size !== secondaryRoles.length
    || secondaryModes.some(mode => !['work', 'conversation', 'roleplay'].includes(mode))
    || secondaryRoles.some(id => !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/u.test(id))
    || !Number.isSafeInteger(secondaryGpuLayers) || secondaryGpuLayers < 0 || secondaryGpuLayers > 999) {
  throw new Error('Invalid secondary model routing experiment.');
}
if (!root || !path.isAbsolute(root) || !['probe', 'smoke', 'pilot', 'development', 'held_out', 'all', 'general_probe', 'general_dev', 'general_reserved', 'general_boundary', 'adaptive_final', 'adaptive_validation', 'adaptive_chat', 'adaptive_criteria', 'planning_dev', 'planning_holdout', 'planning_confirmation', 'coverage_dev', 'coverage_confirm', 'reliability_dev', 'reliability_holdout', 'answer_dev', 'answer_confirm', 'scenario_dev', 'scenario_confirm', 'history_dev', 'history_confirm', 'history_verification', 'history_style', 'history_order', 'history_ops', 'history_long', 'primary_dev', 'primary_holdout'].includes(suite)
    || !names.length || new Set(names).size !== names.length || names.some(name => !resolveModel(name))
    || (deadline !== null && (!Number.isSafeInteger(deadline) || deadline <= Date.now()))
    || (maxCalls !== null && (!Number.isSafeInteger(maxCalls) || maxCalls < 1))) {
  throw new Error('モデル、評価集合、モデル保存先 と任意の期限・依頼上限を確認してください。');
}
const profilePolicy = process.env.CORE_EVALUATION_PROFILE ?? 'adaptive';
if (!['adaptive', 'configured'].includes(profilePolicy)) throw new Error('Invalid generation profile policy.');
const seeds = process.env.CORE_EVALUATION_SEEDS ? process.env.CORE_EVALUATION_SEEDS.split(',').map(Number) : [123, 456, 789];
if (!seeds.length || new Set(seeds).size !== seeds.length || seeds.some(seed => !Number.isSafeInteger(seed) || seed < 0 || seed > 2147483647)) {
  throw new Error('Invalid evaluation seeds.');
}
const corpus = await loadCoreWorkflowCorpus();
let cases = suite.startsWith('primary_') ? corePrimaryCases(suite === 'primary_dev' ? 'dev' : 'holdout') : suite === 'history_ops' ? coreRoleplayOperationCases() : suite === 'history_long' ? coreLongHistoryCases() : suite === 'history_order' ? coreRoleplayOrderCases() : suite === 'history_style' ? coreRoleplayFormatCases()
  : suite.startsWith('reliability_') ? coreReliabilityCases(suite === 'reliability_dev' ? 'dev' : 'holdout')
  : suite.startsWith('history_') ? coreHistoryCases(suite === 'history_dev' ? 'dev' : suite === 'history_verification' ? 'verification' : 'confirm')
  : suite.startsWith('scenario_') ? coreScenarioCases(suite === 'scenario_dev' ? 'dev' : 'confirm')
  : suite.startsWith('answer_') ? coreAnswerQualityCases(suite === 'answer_dev' ? 'dev' : 'confirm')
  : suite.startsWith('coverage_') ? coreCoverageCases(suite === 'coverage_dev' ? 'dev' : 'confirm')
  : suite.startsWith('planning_') ? coreWorkDesignCases(suite === 'planning_dev' ? 'dev' : suite === 'planning_holdout' ? 'holdout' : 'confirmation')
  : suite === 'adaptive_criteria' ? adaptiveCriteriaHoldout : suite === 'adaptive_chat' ? adaptiveChatHoldout : suite === 'adaptive_validation' ? adaptiveValidationHoldout : suite === 'adaptive_final' ? adaptiveHoldout : suite.startsWith('general_') ? coreGeneralCases(suite === 'general_reserved' ? 'reserved' : 'development')
  : corpus.flatMap(({ name, benchmark }) => selectCoreCases(benchmark, suite)
    .map(item => ({ ...item, key: name + ':' + item.id })));
if (process.env.CORE_PRIMARY_CASE_INDICES) {
  if (!suite.startsWith('primary_')) throw new Error('Primary selection requires a primary suite.');
  const indices = process.env.CORE_PRIMARY_CASE_INDICES.split(',').map(Number);
  if (!indices.length || indices.some(index => !Number.isInteger(index) || index < 0 || index >= cases.length)
      || new Set(indices).size !== indices.length) throw new Error('Invalid primary case indices.');
  cases = cases.filter((_, index) => indices.includes(index));
}
if (process.env.CORE_HISTORY_STYLE_INDICES) {
  if (!['history_style', 'history_order', 'history_ops'].includes(suite)) throw new Error('Style selection requires a roleplay suite.');
  const indices = process.env.CORE_HISTORY_STYLE_INDICES.split(',').map(Number);
  if (!indices.length || indices.some(index => !Number.isInteger(index) || index < 0 || index >= cases.length)
      || new Set(indices).size !== indices.length) throw new Error('Invalid style case indices.');
  cases = cases.filter((_, index) => indices.includes(index));
}
if (process.env.CORE_HISTORY_CASE_INDICES) {
  if (!['history_dev', 'history_confirm', 'history_verification', 'history_long'].includes(suite)) throw new Error('History selection requires a history case suite.');
  const indices = process.env.CORE_HISTORY_CASE_INDICES.split(',').map(Number);
  if (!indices.length || indices.some(index => !Number.isInteger(index) || index < 0 || index >= cases.length)
      || new Set(indices).size !== indices.length) throw new Error('Invalid history case indices.');
  cases = cases.filter((_, index) => indices.includes(index));
}
if (process.env.CORE_SCENARIO_SELECTION) {
  if (!suite.startsWith('scenario_') || !['persona', 'weak'].includes(process.env.CORE_SCENARIO_SELECTION)) throw new Error('Invalid scenario selection.');
  cases = cases.filter(item => process.env.CORE_SCENARIO_SELECTION === 'persona' ? Boolean(item.config.roleplay?.character) : item.intent !== 'mixed');
}
if (suite === 'general_probe') {
  cases = ['direct', 'security', 'change_verify', 'impact_change'].map(intent =>
    cases.find(item => item.intent === intent && item.language === 'ja'));
}
if (suite === 'general_boundary') cases = cases.filter(item => ['direct', 'verify', 'research', 'review', 'no_change'].includes(item.intent));
if (suite === 'probe') cases = cases.slice(0, 1);
if (suite === 'smoke') {
  const intents = ['information', 'plan', 'review', 'security_review', 'verification', 'full_workflow', 'negative_no_change', 'implicit_information'];
  cases = intents.map((intent, index) => cases.find(item => item.intent === intent
    && item.language === (index % 2 ? 'ja' : 'en')) ?? cases.find(item => item.intent === intent)).filter(Boolean);
}
const config = JSON.parse((await readFile('config.json', 'utf8')).replace(/^\uFEFF/u, ''));
const knownRoutingRoles = new Set(['core', 'answer', ...config.role_contracts.generic_agent.roles.map(role => role.id)]);
if (secondaryRoles.some(role => !knownRoutingRoles.has(role))) throw new Error('Unknown secondary role.');
const roleTemperatures = parseEvaluationRoleTemperatures(process.env.CORE_EVALUATION_ROLE_TEMPERATURES,
  [...config.role_contracts.generic_agent.roles.map(role => role.id), 'answer']);
if (Object.keys(roleTemperatures).length && profilePolicy !== 'adaptive') throw new Error('Role temperatures require adaptive profiles.');
const ledger = path.resolve('runtime', `core-multiseed-${randomUUID()}.jsonl`);
const file = await open(ledger, 'wx');
await file.close();
const record = async row => { await appendFile(ledger, JSON.stringify(row) + '\n'); };
const productRoots = ['src/application/role-execution-application.js', 'src/application/workflow-execution-application.js',
  'src/application/session-task-template.js'];
const evaluatorFiles = ['scripts/evaluate-core-multiseed.js', 'scripts/core-multiseed-cases.js',
    'src/platform/koboldcpp-chat-template.js', 'src/domain/koboldcpp-chat-messages.js',
  'src/platform/completion-http-adapter.js',
  'scripts/core-evaluation-catalog.js', 'scripts/core-work-design-cases.js', 'scripts/core-coverage-cases.js', 'scripts/core-coverage-review-experiment.js', 'scripts/core-minimal-planning-prompt.js', 'scripts/core-work-gate-experiment.js', 'scripts/core-output-order-experiment.js', 'scripts/core-boundary-examples-experiment.js', 'scripts/core-decomposition-prompt.js', 'scripts/core-answer-quality-cases.js', 'scripts/core-scenario-cases.js', 'scripts/core-catalog-schema-experiment.js', 'scripts/core-history-cases.js', 'scripts/core-roleplay-format-cases.js', 'scripts/core-roleplay-order-cases.js', 'scripts/core-roleplay-operation-cases.js',
  'src/domain/curated-text-models.js', 'src/domain/curated-text-model-additions.js',
  'src/domain/curated-text-model-variants.js', 'src/domain/curated-text-model-quantizations.js',
  'scripts/core-multiseed-prompt-candidate.js', 'scripts/core-role-decision-experiment.js',
  'scripts/core-review-prompt-experiment.js', 'scripts/core-general-cases.js',
  'scripts/core-adaptive-holdout.js', 'scripts/core-adaptive-final-holdout.js', 'scripts/core-adaptive-validation-holdout.js', 'scripts/core-adaptive-chat-holdout.js', 'scripts/core-adaptive-criteria-holdout.js', 'scripts/core-japanese-prompt-experiment.js',
  'scripts/core-per-role-experiment.js',
  'scripts/core-outcome-prompt-experiment.js', 'scripts/core-role-id-experiment.js',
    'tests-node/test-infrastructure/source-dependency-audit.js', 'scripts/core-synthetic-workspace.js'];
evaluatorFiles.push('scripts/core-evaluation-seeds.js', 'scripts/core-position-plan-experiment.js', 'scripts/core-legacy-catalog-experiment.js', 'scripts/core-consensus-experiment.js', 'scripts/core-mode-consistency-experiment.js', 'scripts/core-staged-outcomes-experiment.js', 'scripts/core-split-contract-experiment.js', 'scripts/core-reliability-cases.js', 'scripts/core-grounded-roles-experiment.js', 'scripts/core-primary-cases.js', 'scripts/core-outcome-map-experiment.js', 'scripts/score-roleplay-format.js');
evaluatorFiles.push('scripts/core-evidence-boundary-experiment.js');
evaluatorFiles.push('scripts/core-calibrated-routing-experiment.js', 'src/domain/model-routing-policy.js', 'src/domain/llama-cpp-launch.js');
evaluatorFiles.push('src/domain/local-execution-resources.js', 'src/platform/model-structure-inspection.js');
async function sourceFingerprints() {
  const fingerprintFiles = async files => sha256(JSON.stringify(await Promise.all(files.map(async name => [name, sha256(await readFile(name))]))));
  const product = await fingerprintCoreSources({ roots: productRoots, readSource: readFile, collectSpecifiers: collectRelativeModuleSpecifiers });
  const configText = await readFile('config.json', 'utf8');
  const currentConfig = JSON.parse(configText.replace(/^\uFEFF/u, ''));
  // 評価に使わないバックエンド起動設定の変更は試行条件を変えない。
  const effectiveConfig = { role_contracts: currentConfig.role_contracts, workflow_settings: currentConfig.workflow_settings,
    request_parameters: currentConfig.koboldcpp?.request_parameters, json_retry_limit: currentConfig.json_retry_limit,
    core_generation_policy: currentConfig.core_generation_policy, generation_profiles: currentConfig.generation_profiles };
  const prompt = await fingerprintFiles(await Promise.all(config.role_contracts.generic_agent.roles.map(async role => {
    const file = 'data/default-user/sysprompt/' + role.id + '.json';
    try { await readFile(file); return file; } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  })).then(files => files.filter(Boolean)));
  return { product_sha256: sha256(JSON.stringify([product, prompt])),
    evaluator_sha256: await fingerprintFiles(evaluatorFiles),
    config_sha256: sha256(configText), effective_config_sha256: sha256(JSON.stringify(effectiveConfig)) };
}
const sources = await sourceFingerprints();
let calibration = null, calibrationFile = null, calibrationHash = null;
if (calibrationPath) {
  calibrationFile = await realpath(calibrationPath);
  const relative = path.relative(await realpath('runtime'), calibrationFile);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || !relative.endsWith('.json')) {
    throw new Error('Calibration must be an evaluation artifact under runtime.');
  }
  const bytes = await readFile(calibrationFile);
  calibrationHash = sha256(bytes);
  calibration = JSON.parse(bytes.toString('utf8'));
  if (calibration.method !== 'single_role_substitution_with_blind_review'
      || calibration.baselineId !== names[0] || calibration.candidateId !== secondaryName
      || calibration.baselineRevision !== resolveModel(names[0])[1] || calibration.candidateRevision !== resolveModel(secondaryName)[1]
      || calibration.source?.product !== sources.product_sha256 || calibration.source?.evaluator !== sources.evaluator_sha256
      || calibration.source?.config !== sources.effective_config_sha256 || seeds.length < 3) {
    throw new Error('Calibration does not match the evaluation source or models.');
  }
}
async function verifySources() {
  const current = await sourceFingerprints();
  if (Object.keys(sources).filter(key => key !== 'config_sha256').some(key => sources[key] !== current[key])) {
    throw Object.assign(new Error('Core evaluation sources changed during the run.'), { code: 'CORE_EVALUATION_SOURCE_CHANGED' });
  }
  if (calibrationFile && sha256(await readFile(calibrationFile)) !== calibrationHash) throw new Error('Calibration changed during evaluation.');
}
await record({ phase: 'start', suite, names, seeds, secondary_model: secondaryName, secondary_roles: secondaryRoles,
    backend, answer_review_batch_size: answerReviewBatchSize,
    routing_calibration_sha256: calibrationHash,
  secondary_modes: secondaryModes,
  secondary_gpu_layers: secondaryName ? secondaryGpuLayers : null,
  retry_seed_policy: retrySeedPolicy, profile_policy: profilePolicy, use_model_profile: useModelProfile, prompt_variant: promptVariant, reporter_variant: reporterVariant, core_schema_variant: coreSchemaVariant, generation_policy: generationPolicy, evaluation_temperature: evaluationTemperature, role_temperatures: roleTemperatures, candidate_sha256: sha256(JSON.stringify([compactCorePrompt, guidedCorePrompt, independentCorePrompt, answerBoundaryCorePrompt, demonstratedCorePrompt, expandedExamplesCorePrompt, bilingualExamplesCorePrompt, decisionCorePrompt, reviewCorePrompt, japaneseCorePrompt, assessRolePrompt, orderRolesPrompt, outcomeCorePrompt, decompositionInstruction, responsibilityInstruction, reporterQualityInstruction, outcomeMapInterpretationPrompt, outcomeMapSelectionPrompt])), deadline, max_calls: maxCalls, cases: cases.map(c => c.key),
  ...sources, workspace_policy: workspacePolicy,
  max_workflow_roles: config.workflow_settings.max_workflow_roles,
  corpus_sha256: sha256(JSON.stringify(cases)), contracts_sha256: sha256(JSON.stringify(config.role_contracts)) });
const inspect = createKoboldCppPortOwnershipInspector();
  const portApi = createKoboldCppProcessPort({ backend, spawnImpl: createPlatformBackgroundSpawn({ platform: 'win32', reportChildPid: true,
  resolveWindowsLauncher: () => buildWindowsHiddenConsoleLauncher({ outputPath: path.resolve('runtime/windows/hidden-console-launcher.exe') }) }) });
let child, port, secondaryChild, secondaryPort, activeSecondary = false;
const currentPort = () => activeSecondary ? secondaryPort : port;
const controller = new AbortController();
const abort = () => controller.abort();
let deadlineTimer;
function scheduleDeadline() {
  if (deadline === null) return;
  const remaining = deadline - Date.now();
  if (remaining <= 0) { abort(); return; }
  deadlineTimer = setTimeout(scheduleDeadline, Math.min(remaining, 2_147_483_647));
  deadlineTimer.unref();
}
scheduleDeadline();
let totalCalls = 0;
process.once('SIGINT', abort);
process.once('SIGTERM', abort);
const signal = controller.signal;
async function fingerprint(filePath) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filePath, { signal })) hash.update(chunk);
  return hash.digest('hex');
}
async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const value = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return value;
}
function llamaEvaluationPlan(executablePath, model, port, layers) {
  const plan = createLlamaCppLaunchPlan({ executablePath, pathApi: path, settings: {
    active_connection_profile_id: 'evaluation', connection_profiles: [{ id: 'evaluation', local_backend: 'llama-cpp',
      protocol: 'openai-chat-completions', host: '127.0.0.1', port, model_id: 'evaluation' }],
    paths: { model_file: model, model_directories: [path.dirname(model)] }, request_parameters: { context_size: 8192 },
    llama_cpp: { build: 'cpu', startup_parameters: [] } } });
  const args = [...plan.args];
  args[args.indexOf('--n-gpu-layers') + 1] = String(layers < 0 ? 999 : layers);
  // 構造化回答を推論出力で消費しない。
  args.push('--reasoning', 'off');
  return { ...plan, args };
}
async function owned() {
  if (deadline !== null && Date.now() >= deadline) abort();
  signal.throwIfAborted();
  const owner = activeSecondary ? secondaryChild : child;
  if (!owner || await inspect({ port: currentPort(), pid: await owner.listenerPid, ownsPid: owner.ownsPid, signal }) !== 'owned') {
    throw new Error('Local listener ownership unavailable.');
  }
}
const prepareChat = createKoboldCppChatTemplatePreparation({ fetchImpl: async (...args) => {
  await owned();
  return fetch(...args);
} });
async function hardware() {
  let gpu = null;
  try {
    const { stdout } = await promisify(execFile)('nvidia-smi', ['--query-gpu=memory.free,memory.total', '--format=csv,noheader,nounits'],
      { windowsHide: true, timeout: 5000, signal });
    gpu = stdout.trim().split(/\r?\n/u).map(line => line.split(',').map(v => Number(v.trim())));
  } catch { signal.throwIfAborted(); }
  return { free_ram_bytes: freemem(), gpu_mib_free_total: gpu };
}
const stopAfterDesign = new Error('Design captured.');
const trials = [];
try {
  const configuredExecutable = backend === 'llama-cpp' ? process.env.CORE_EVALUATION_LLAMA_EXECUTABLE
    : process.env.CORE_EVALUATION_KOBOLDCPP_EXECUTABLE ?? path.resolve('runtime/koboldcpp/koboldcpp.exe');
  if (!path.isAbsolute(configuredExecutable)) throw new Error('KoboldCpp executable path must be absolute.');
  const executablePath = await realpath(configuredExecutable);
  const executableHash = await fingerprint(executablePath);
  const expectedExecutable = backend === 'llama-cpp' ? 'fd312169d2c8e477bfee1ee09a9ded4f925e2caee513e1d9bdbd0e94dcaca48e'
    : '7c5b28ef064a8e3671884947bb6814215b6b78d77ac41ee5e44caa71f3d7d5a9';
  if (executableHash !== expectedExecutable) throw new Error('Backend fingerprint changed.');
  const modelRoot = await realpath(root);
  for (const name of names) {
    await verifySources();
    const [relative, expectedHash] = resolveModel(name);
    const model = await realpath(path.join(modelRoot, relative));
    const rel = path.relative(modelRoot, model);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || await fingerprint(model) !== expectedHash) throw new Error('Model identity changed.');
    const resources = await hardware();
    await record({ phase: 'model_start', name, model_sha256: expectedHash, executable_sha256: executableHash, resources, gpu_layers: gpuLayers });
    port = await freePort();
    if (await inspect({ port }) !== 'unbound') throw new Error('Port unavailable.');
    const plan = backend === 'llama-cpp' ? llamaEvaluationPlan(executablePath, model, port, gpuLayers)
      : createKoboldCppLaunchPlan({ executablePath, modelDirectory: path.dirname(model), pathApi: path,
      settings: { server: { host: '127.0.0.1', port }, paths: { model_file: model, model_directories: [path.dirname(model)] }, request_parameters: { context_size: 8192 },
        startup_parameters: [{ name: 'threads', value: 0 }, { name: 'gpulayers', value: gpuLayers },
          { name: 'batchsize', value: 256 }, { name: 'ubatchsize', value: 128 }, { name: 'quantkv', value: 'q8_0' }] } });
    const startupStarted = performance.now();
    child = await portApi.startProcess(plan);
    try {
      try { await portApi.waitUntilReady({ host: '127.0.0.1', port, child, timeoutMs: 180000, signal }); }
      catch (error) {
        await record({ phase: 'startup_failed', model: name, code: error.code ?? error.name,
          diagnostics: child.getStartupDiagnostics?.() ?? null });
        throw error;
      }
      await record({ phase: 'model_ready', model: name, startup_ms: Math.round(performance.now() - startupStarted),
        resources: await hardware() });
      if (secondaryName) {
        const [secondaryRelative, secondaryHash] = resolveModel(secondaryName);
        const secondaryModel = await realpath(path.join(modelRoot, secondaryRelative));
        const relativeToRoot = path.relative(modelRoot, secondaryModel);
        if (!relativeToRoot || relativeToRoot.startsWith('..') || path.isAbsolute(relativeToRoot)
            || await fingerprint(secondaryModel) !== secondaryHash) throw new Error('Secondary model identity changed.');
        const secondaryBytes = (await stat(secondaryModel)).size;
        const resources = await hardware();
        const offload = secondaryGpuLayers > 0
          ? (await inspectModelStructure(secondaryModel, { resourceShape: true, offloadShape: true })).resource_shape?.offload : null;
        const gpuRequired = secondaryGpuLayers > 0 ? estimateGpuOffloadBytes(offload, secondaryGpuLayers, 2 * 2 ** 30) : 0;
        if (freemem() < (await stat(model)).size + secondaryBytes + 4 * 2 ** 30
            || (secondaryGpuLayers > 0 && (gpuRequired === null || !resources.gpu_mib_free_total?.length
              || resources.gpu_mib_free_total[0][0] * 2 ** 20 < gpuRequired))) {
          throw new Error('Insufficient observed resources for secondary model.');
        }
        secondaryPort = await freePort();
        if (await inspect({ port: secondaryPort }) !== 'unbound') throw new Error('Secondary port unavailable.');
        const secondaryPlan = backend === 'llama-cpp' ? llamaEvaluationPlan(executablePath, secondaryModel, secondaryPort, secondaryGpuLayers)
          : createKoboldCppLaunchPlan({ executablePath, modelDirectory: path.dirname(secondaryModel), pathApi: path,
          settings: { server: { host: '127.0.0.1', port: secondaryPort }, paths: { model_file: secondaryModel, model_directories: [path.dirname(secondaryModel)] },
            request_parameters: { context_size: 8192 }, startup_parameters: [{ name: 'threads', value: 0 },
              { name: 'gpulayers', value: secondaryGpuLayers }, { name: 'batchsize', value: 256 },
              { name: 'ubatchsize', value: 128 }, { name: 'quantkv', value: 'q8_0' }] } });
        const secondaryStartup = performance.now();
        secondaryChild = await portApi.startProcess(secondaryPlan);
        try { await portApi.waitUntilReady({ host: '127.0.0.1', port: secondaryPort, child: secondaryChild, timeoutMs: 180000, signal }); }
        catch (error) {
          await record({ phase: 'startup_failed', model: secondaryName, code: error.code ?? error.name,
            diagnostics: secondaryChild.getStartupDiagnostics?.() ?? null });
          throw error;
        }
        await record({ phase: 'secondary_ready', model: secondaryName, model_sha256: secondaryHash,
          gpu_layers: secondaryGpuLayers, estimated_gpu_bytes: gpuRequired, resources, startup_ms: Math.round(performance.now() - secondaryStartup),
          ready_resources: await hardware() });
      }
      for (const item of cases) for (const seed of seeds) {
        signal.throwIfAborted();
        const started = performance.now();
        const trialWindow = createEvaluationWindow(signal, 150000);
        const trialSignal = trialWindow.signal;
        await record({ phase: 'trial_start', model: name, case_id: item.key, seed });
        let rawRoles = null, proposed = null, installed = null, calls = 0, code = null, rawShape = null, schemaError = null, answer = null;
        let blockedRole = null;
        const usage = { prompt_tokens: 0, completion_tokens: 0, missing: 0 };
        let decisionCatalog = null, positionCatalog = null, reviewPass = false, assessmentPhase = 'assess', activeSeed = seed;
        const consensusTrace = [];
        let groundedTrace = [];
        let outcomePhase = 'extract', extractedOutcomes = null, splitPhase = 'plan', outcomeMapPhase = 'interpret';
        const rejections = [], policyDiagnostics = [], verificationTrace = [], styleTrace = [], qualityTrace = [], selectionTrace = [], routeTrace = [];
        const countTokens = async (_config, messages) => {
            trialWindow.check();
            await owned();
            trialWindow.check();
            const prompt = typeof messages === 'string' ? messages : messages.map(m => m.role + ': ' + m.content).join('\n');
            await record({ phase: 'transport', operation: 'token_count_start', model: name, case_id: item.key, seed });
            const response = await fetch(`http://127.0.0.1:${currentPort()}${backend === 'llama-cpp' ? '/tokenize' : '/api/extra/tokencount'}`, { method: 'POST', redirect: 'error',
                headers: { 'content-type': 'application/json' }, body: JSON.stringify(backend === 'llama-cpp'
                  ? { content: prompt, add_special: true, parse_special: true } : { prompt }),
              signal: AbortSignal.any([trialSignal, AbortSignal.timeout(45000)]) });
            if (!response.ok) { await response.body?.cancel(); throw new Error('Token count failed.'); }
              const counted = await response.json();
              const value = backend === 'llama-cpp' && Array.isArray(counted.tokens) ? counted.tokens.length : counted.value;
            await record({ phase: 'transport', operation: 'token_count_complete', model: name, case_id: item.key, seed });
            if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid token count.');
            return value + (Array.isArray(messages) ? messages.length * 16 : 0);
          };
        const execute = createRoleExecutionApplication({
          answerReviewBatchSize,
          countTokens,
          resolveSystemPrompt: async role => {
            if (role.id === 'answer' && reporterVariant === 'named' && item.config?.roleplay?.character) {
              return createScenarioNamedCharacterPrompt(item.config.roleplay);
            }
            if (role.id === 'answer' && reporterVariant === 'character' && item.config?.roleplay?.character) return scenarioCharacterPrompt;
            if (role.id === 'answer') return directAnswerPurpose
              + (reporterVariant !== 'baseline' ? reporterQualityInstruction : '')
              + (reporterVariant === 'scoped' ? scenarioScopeInstruction : '')
              + (reporterVariant === 'persona' && item.config?.roleplay?.character ? scenarioPersonaInstruction : '');
            if (role.id === 'core' && promptVariant === 'compact') return compactCorePrompt;
            if (role.id === 'core' && promptVariant === 'minimal_product') return minimalPlanningPrompt;
            if (role.id === 'core' && promptVariant === 'staged_outcomes' && outcomePhase === 'extract') return extractOutcomesPrompt;
            if (role.id === 'core' && promptVariant === 'compact_summary') {
              const doc = JSON.parse((await readFile('data/default-user/sysprompt/core.json', 'utf8')).replace(/^\uFEFF/u, ''));
              return doc.content.split('# Output')[0] + '\nReturn only the required structured fields. The application supplies display summaries.';
            }
            if (role.id === 'core' && promptVariant === 'outcome_map') return outcomeMapPhase === 'interpret'
              ? outcomeMapInterpretationPrompt : outcomeMapSelectionPrompt;
            if (role.id === 'core' && promptVariant === 'split_contract') {
              if (splitPhase === 'plan') return planOnlyPrompt;
              const doc = JSON.parse((await readFile('data/default-user/sysprompt/core.json', 'utf8')).replace(/^\uFEFF/u, ''));
              return doc.content.split('# Workflow')[0] + interpretationOnlySuffix;
            }
            if (role.id === 'core' && promptVariant === 'guided') return guidedCorePrompt;
            if (role.id === 'core' && promptVariant === 'last_goal') return guidedCorePrompt;
            if (role.id === 'core' && promptVariant === 'independent') return independentCorePrompt;
            if (role.id === 'core' && promptVariant === 'answer_boundary') return answerBoundaryCorePrompt;
            if (role.id === 'core' && promptVariant === 'demonstrated') return demonstratedCorePrompt;
            if (role.id === 'core' && promptVariant === 'expanded') return expandedExamplesCorePrompt;
            if (role.id === 'core' && promptVariant === 'bilingual') return bilingualExamplesCorePrompt;
            if (role.id === 'core' && promptVariant === 'role_id') return roleIdCorePrompt;
            if (role.id === 'core' && promptVariant === 'decision') return decisionCorePrompt;
            if (role.id === 'core' && promptVariant === 'japanese') return japaneseCorePrompt;
            if (role.id === 'core' && promptVariant === 'outcome') return outcomeCorePrompt;
            if (role.id === 'core' && promptVariant === 'per_role') return assessmentPhase === 'assess' ? assessRolePrompt : orderRolesPrompt;
            if (role.id === 'core' && promptVariant === 'reviewed') return reviewPass ? reviewCorePrompt : guidedCorePrompt;
            try { const doc = JSON.parse((await readFile(path.resolve('data/default-user/sysprompt', role.id + '.json'), 'utf8')).replace(/^\uFEFF/u, ''));
              const prompt = doc.content ?? doc.description ?? doc.prompt ?? doc.text ?? role.purpose;
              return role.id !== 'core' ? prompt : promptVariant === 'scenario_scope' ? prompt + scenarioCoreInstruction
                : promptVariant === 'evidence_boundary' ? prompt + evidenceBoundaryInstruction
                : promptVariant === 'work_gate' ? prompt + workGateInstruction
                : promptVariant === 'role_strings' ? prompt + '\nFor workflow.roles return an ordered array of exact role ID strings. The application supplies display names.'
                : promptVariant === 'boundary_examples' ? prompt + boundaryExamples
                : promptVariant === 'position_plan' ? prompt + '\nFor workflow.roles return one position per available role ID. Use 0 for unused roles and distinct positive execution positions for selected roles.'
                : promptVariant === 'compact_ids' ? prompt + '\nFor workflow.roles return only the exact role ID in each entry. The application supplies display names. Do not generate display_name.'
                : promptVariant === 'coverage_review' && reviewPass ? prompt + coverageReviewInstruction
                : promptVariant === 'responsibilities' ? prompt + decompositionInstruction + responsibilityInstruction
                : promptVariant === 'decomposition' ? prompt + decompositionInstruction : prompt;
            } catch (error) { if (error.code !== 'ENOENT') throw error; return role.purpose; }
          },
          resolveCoreGenerationConfig: evaluationTemperature !== null ? config => {
            const structured = coreGenerationConfig(config);
            return { ...structured, override: { ...structured.override, temperature: evaluationTemperature } };
          } : generationPolicy === 'greedy' ? config => {
            const structured = coreGenerationConfig(config);
            return { ...structured, override: { ...structured.override, temperature: 0 } };
          } : generationPolicy === 'candidate' ? coreGenerationConfig : resolveConfiguredCoreGeneration,
          monotonicNow: () => performance.now(),
          sendCompletion: async (_config, request, options = {}) => {
            trialWindow.check();
            if (!isAllowedEvaluationSeed(request, activeSeed, config.json_retry_limit ?? 0)) {
              throw new Error('Effective seed mismatch.');
            }
            const requestedSeed = request.seed;
            if (retrySeedPolicy === 'fixed') request = { ...request, seed: activeSeed };
            const compactSummary = promptVariant === 'compact_summary' && request.response_format?.json_schema?.name === 'core_response';
            const grounded = ['grounded_roles', 'grounded_roles_keep'].includes(promptVariant)
              && request.response_format?.json_schema?.name === 'core_response';
            if (grounded) request = { ...request, messages: request.messages.map((message, index) => index === 0
              ? { ...message, content: message.content + '\nFor each selected role include source_quote, an exact short excerpt from the request or conversation, and contribution, the distinct outcome this role supplies. Select no role without a distinct contribution. The schema requires these fields in addition to the role ID.' } : message),
              response_format: { ...request.response_format, json_schema: { ...request.response_format.json_schema,
                schema: groundCoreRoleSchema(request.response_format.json_schema.schema) } } };
            if (compactSummary) request = { ...request, response_format: { ...request.response_format,
              json_schema: { ...request.response_format.json_schema, schema: omitCoreSummary(request.response_format.json_schema.schema) } } };
            await owned();
            trialWindow.check();
            if ((maxCalls !== null && totalCalls >= maxCalls) || (deadline !== null && Date.now() >= deadline)) { abort(); signal.throwIfAborted(); }
            totalCalls++; calls++;
              const transportStarted = performance.now(), transportModel = activeSecondary ? secondaryName : name;
              await record({ phase: 'transport', operation: 'completion_start', model: transportModel, case_id: item.key, seed,
              requested_seed: requestedSeed, effective_seed: request.seed, temperature: request.temperature });
              const prepared = backend === 'llama-cpp' ? request : await prepareChat({ protocol: 'koboldcpp', api_server: `http://127.0.0.1:${currentPort()}`,
              generate_path: '/v1/chat/completions' }, request, { signal: trialSignal });
            await owned();
            const response = await fetch(`http://127.0.0.1:${currentPort()}/v1/chat/completions`, { method: 'POST', redirect: 'error', credentials: 'omit',
              headers: { 'content-type': 'application/json' }, signal: AbortSignal.any([trialSignal, ...(options.signal ? [options.signal] : []), AbortSignal.timeout(120000)]),
              body: JSON.stringify({ ...prepared, stream: false }) });
            if (!response.ok) { await response.body?.cancel(); throw new Error('Completion HTTP ' + response.status); }
            const result = await response.json();
            if (grounded && result.choices?.[0]?.message?.content) {
              const parsed = JSON.parse(result.choices[0].message.content);
              const sources = [item.goal, ...(item.conversationMessages ?? []).map(message => message.content)];
              const groundedResult = readGroundedCoreRoles(parsed, sources);
              groundedTrace = groundedResult.trace;
              if (promptVariant === 'grounded_roles_keep') groundedResult.value.workflow.roles = parsed.workflow.roles.map(({ role }) => ({ role }));
              result.choices[0].message.content = JSON.stringify(groundedResult.value);
            }
            if (compactSummary) {
              const message = result.choices?.[0]?.message;
              if (message?.content) message.content = JSON.stringify(restoreCoreSummary(JSON.parse(message.content)));
            }
            if (Number.isSafeInteger(result.usage?.prompt_tokens) && Number.isSafeInteger(result.usage?.completion_tokens)) {
              usage.prompt_tokens += result.usage.prompt_tokens; usage.completion_tokens += result.usage.completion_tokens;
            } else usage.missing++;
              await record({ phase: 'transport', operation: 'completion_complete', model: transportModel, case_id: item.key, seed,
                elapsed_ms: Math.round(performance.now() - transportStarted),
                prompt_tokens: Number.isSafeInteger(result.usage?.prompt_tokens) ? result.usage.prompt_tokens : null,
                completion_tokens: Number.isSafeInteger(result.usage?.completion_tokens) ? result.usage.completion_tokens : null });
            if (request.response_format?.json_schema?.name === 'core_response') { rawRoles = null; rawShape = null; }
            try {
              let parsed = JSON.parse(result.choices[0].message.content);
              const schemaName = request.response_format?.json_schema?.name;
              if (promptVariant === 'roles_authoritative' && schemaName === 'core_response') {
                parsed = retainSelectedWorkMode(parsed);
                result.choices[0].message.content = JSON.stringify(parsed);
              }
              if (process.env.CORE_HISTORY_CASE_INDICES || ['history_style', 'history_ops'].includes(suite)) {
                if (schemaName === 'core_response') qualityTrace.push({ role: 'core', interpretation: parsed.interpretation });
                if (schemaName === 'answer_quality_requirements_response') qualityTrace.push({ role: 'requirements', requirements: parsed.requirements });
                if (schemaName === 'answer_quality_review_response') qualityTrace.push({ role: 'review',
                  checks: Object.entries(parsed.checks ?? {}).map(([id, { status, segment_ids, feedback }]) => ({ id, status, segment_ids, feedback })) });
                if (schemaName === 'answer_quality_repair_response') qualityTrace.push({ role: 'repair',
                  ids: Object.keys(parsed.patches ?? {}) });
              }
              if (['history_style', 'history_order', 'history_ops'].includes(suite)) {
                const schemaName = request.response_format?.json_schema?.name;
                if (schemaName === 'core_response') styleTrace.push({ role: 'core', interpretation: parsed.interpretation, workflow: parsed.workflow });
                if (schemaName === 'answer_response') {
                  const format = request.messages.filter(message => typeof message.content === 'string').map(message => {
                    try { return JSON.parse(message.content).roleplay_format; } catch { return undefined; }
                  }).find(Boolean);
                  if (format) styleTrace.push({ role: 'format', format });
                  const presentation = format?.order?.mode === 'exact' && Array.isArray(parsed.presentation?.segments)
                    ? { ...parsed.presentation, segments: parsed.presentation.segments.map((text, index) => ({
                      kind: format.order.kinds[index], text,
                    })) } : parsed.presentation;
                  styleTrace.push({ role: 'answer', presentation });
                }
                if (schemaName === 'roleplay_format_response') styleTrace.push({ role: 'format_settings', settings: parsed.settings });
                if (['dialogue', 'narration', 'order'].some(kind => schemaName === 'roleplay_format_source_' + kind + '_response')) {
                  styleTrace.push({ role: 'format_source', kind: schemaName.slice('roleplay_format_source_'.length, -'_response'.length), source_id: parsed.source_id });
                }
                if (['dialogue', 'narration', 'order'].some(kind => schemaName === 'roleplay_format_' + kind + '_response')) {
                  styleTrace.push({ role: 'format_part', kind: schemaName.slice('roleplay_format_'.length, -'_response'.length), decision: parsed.decision });
                }
              }
              if (suite === 'history_verification') {
                const schemaName = request.response_format?.json_schema?.name;
                if (schemaName === 'core_response') verificationTrace.push({ role: 'core', interpretation: parsed.interpretation, workflow: parsed.workflow });
                if (schemaName === 'verifier_response') verificationTrace.push({ role: 'verifier', verified: parsed.verified,
                  evidence: parsed.evidence, findings: parsed.findings });
              }
              const workflow = promptVariant === 'position_plan' ? expandPositionPlan(parsed, positionCatalog).workflow : promptVariant === 'decision'
                ? convertCoreDecision(parsed, decisionCatalog, config.workflow_settings.max_workflow_roles).workflow : parsed.workflow;
              rawRoles = workflow.roles.map(r => typeof r === 'string' ? r : r.role);
              rawShape = { result: typeof parsed.result, role_text: typeof parsed.role_text,
                clarification_count: Array.isArray(parsed.clarification_questions) ? parsed.clarification_questions.length : null,
                role_count: rawRoles.length };
            } catch {}
            return result;
          },
        });
        const virtualWorkspace = workspacePolicy === 'synthetic' ? createCoreSyntheticWorkspace(item.key) : null;
        const executeSelectedRole = async args => {
          if (args.role.id !== 'core') {
            if (!executeAnswers) throw stopAfterDesign;
            if (args.role.id === 'conversation_context_selector') {
              const items = JSON.parse(args.input.context);
              const result = await execute(args);
              selectionTrace.push({ selected: result.indices.flatMap(index => {
                const item = items.find(entry => entry.index === index);
                return item ? [{ turn: item.turn, offset: item.start, role: item.role }] : [];
              }) });
              return result;
            }
            // Improver は提案のみを返す。実際の変更確定を行う Executor は合成評価でも禁止する。
            if ((suite.startsWith('answer_') || suite.startsWith('scenario_') || suite.startsWith('primary_') || suite.startsWith('history_'))
                && args.role.id === 'executor' && !virtualWorkspace) {
              blockedRole = args.role.id;
              throw Object.assign(new Error('Workspace effects are forbidden in answer quality evaluation.'), {
                code: 'EVALUATION_EFFECT_FORBIDDEN',
              });
            }
            return execute(args);
          }
          if (promptVariant === 'decision') {
            decisionCatalog = args.availableRoles.filter(role => args.input.available_roles.some(entry => entry.id === role.id));
          }
          if (promptVariant === 'position_plan') positionCatalog = args.availableRoles.filter(role => args.input.available_roles.some(entry => entry.id === role.id));
          const decisionOptions = promptVariant === 'decision' ? {
            outputSchema: createDecisionSchema(decisionCatalog, config.workflow_settings.max_workflow_roles),
            validateResult: async value => args.validateResult?.(convertCoreDecision(value, decisionCatalog, config.workflow_settings.max_workflow_roles)),
          } : {};
          const onValidationRejection = event => {
            rejections.push({ category: event.category, stage: event.validationStage, code: event.validationCode });
            args.onValidationRejection?.(event);
          };
          let input = promptVariant === 'legacy_catalog' || promptVariant === 'legacy_verifier'
            ? withPreviousCorePurposes(args.input, promptVariant === 'legacy_verifier' ? ['verifier'] : undefined) : args.input;
          let options = promptVariant === 'artifact_execution' ? { validateResult: async result => {
            await args.validateResult?.(result);
            checkArtifactExecutionPlan(result, args.input.available_roles);
          } } : {};
          let roleIdCatalog;
          if (coreSchemaVariant === 'catalog') {
            const catalog = args.input.available_roles;
            options = { outputSchema: bindCoreRoleSelectionSchema(args.outputSchema ?? args.role.output_schema, catalog) };
          }
          if (promptVariant === 'role_id' || promptVariant === 'compact_ids') {
            roleIdCatalog = args.availableRoles.filter(role => args.input.available_roles.some(entry => entry.id === role.id));
            options = { outputSchema: createRoleIdSchema(args.outputSchema, roleIdCatalog), validateResult: async value => {
              await args.validateResult?.(expandRoleIds(value, roleIdCatalog));
            } };
          }
          if (promptVariant === 'role_strings') {
            roleIdCatalog = args.availableRoles.filter(role => args.input.available_roles.some(entry => entry.id === role.id));
            const schema = structuredClone(args.outputSchema);
            schema.properties.workflow.properties.roles.items = { type: 'string', enum: roleIdCatalog.map(role => role.id) };
            const expand = value => expandRoleIds({ ...value, workflow: { ...value.workflow,
              roles: value.workflow.roles.map(role => ({ role })) } }, roleIdCatalog);
            options = { outputSchema: schema, validateResult: async value => args.validateResult?.(expand(value)) };
          }
          if (promptVariant === 'work_gate') {
            options = { outputSchema: createWorkGateSchema(args.outputSchema),
              validateResult: async value => args.validateResult?.(applyWorkGate(value)) };
          }
          if (promptVariant === 'decision_first') options = { outputSchema: createDecisionFirstSchema(args.outputSchema) };
          if (promptVariant === 'position_plan') options = {
            outputSchema: createPositionPlanSchema(args.outputSchema, positionCatalog, config.workflow_settings.max_workflow_roles),
            validateResult: async value => args.validateResult?.(expandPositionPlan(value, positionCatalog)),
          };
          if (promptVariant === 'last_goal') {
            const role = structuredClone(args.role);
            const { goal, ...properties } = role.input_schema.properties;
            role.input_schema.properties = { ...properties, goal };
            options = { role };
          }
          if (promptVariant === 'catalog_only') {
            const role = structuredClone(args.role);
            const entry = role.input_schema.properties.available_roles.items;
            delete entry.properties.system_prompt;
            entry.required = entry.required.filter(key => key !== 'system_prompt');
            input = { ...args.input, available_roles: args.input.available_roles.map(({ system_prompt, ...entry }) => entry) };
            options = { role };
          }
          if (promptVariant === 'outcome') {
            options = { outputSchema: createOutcomeSchema(args.outputSchema), validateResult: async result =>
              args.validateResult?.(removeOutcomeNotes(result)) };
          }
          if (promptVariant === 'per_role') {
            const selected = [];
            for (const role of args.input.available_roles) {
              const assessment = await execute({ ...args, input: withCoreAssessmentContext(args.input, 'Candidate role ID', role.id),
                outputSchema: roleAssessmentSchema, validateResult: undefined, onValidationRejection });
              if (assessment.needed) selected.push(role.id);
            }
            assessmentPhase = 'order';
            input = withCoreAssessmentContext({ ...args.input,
              available_roles: args.input.available_roles.filter(role => selected.includes(role.id)) }, 'Selected role IDs', selected);
            options = { validateResult: async result => {
              assertAssessedOrder(result, selected);
              await args.validateResult?.(result);
            } };
          }
          if (promptVariant === 'reviewed') {
            const draft = await execute({ ...args, validateResult: undefined, onValidationRejection });
            input = addCoreDraft(input, draft);
            reviewPass = true;
          }
          if (promptVariant === 'coverage_review') {
            const draft = await execute({ ...args, validateResult: undefined, onValidationRejection });
            if (!needsCoverageReview(draft)) {
              await args.validateResult?.(draft);
              proposed = draft.workflow?.roles?.map(role => role.role) ?? null;
              return draft;
            }
            input = withCoverageDraft(input, draft);
            reviewPass = true;
          }
          const validateCore = options.validateResult ?? decisionOptions.validateResult ?? args.validateResult;
          if (promptVariant === 'outcome_map') {
              const interpretation = await execute({ ...args, outputSchema: createOutcomeInterpretationSchema(args.outputSchema),
                validateResult: undefined, onValidationRejection });
              const outcomes = interpretation.interpretation.purposes ?? [];
              const catalog = args.input.available_roles;
              let mapping;
              if (interpretation.interpretation.modes.includes('work') && !interpretation.clarification_questions.length && outcomes.length) {
                outcomeMapPhase = 'map';
                mapping = await execute({ ...args, input: { ...args.input, context: [args.input.context,
                  'Proposed outcomes (unverified): ' + JSON.stringify(outcomes)].filter(Boolean).join(String.fromCharCode(10)) },
                outputSchema: createOutcomeMapSchema(outcomes, catalog),
                validateResult: async value => args.validateResult?.(assembleOutcomeMap(interpretation, value, catalog,
                  config.workflow_settings.max_workflow_roles)), onValidationRejection });
              }
              const result = assembleOutcomeMap(interpretation, mapping, catalog, config.workflow_settings.max_workflow_roles);
              await args.validateResult?.(result);
              extractedOutcomes = outcomes;
              rawRoles = [...new Set(outcomes.flatMap((_, index) => mapping?.assignments?.['outcome_' + (index + 1)] ?? []))];
              rawShape = { result: typeof interpretation.result, role_text: typeof interpretation.role_text,
                clarification_count: interpretation.clarification_questions.length, role_count: rawRoles.length };
              proposed = result.workflow.roles.map(entry => entry.role);
              return result;
            }
            if (promptVariant === 'split_contract') {
            const schemas = splitCoreSchemas(args.outputSchema);
            const plan = await execute({ ...args, outputSchema: schemas.planning, validateResult: undefined, onValidationRejection });
            splitPhase = 'interpret';
            const interpretation = await execute({ ...args, outputSchema: schemas.interpretation, validateResult: undefined, onValidationRejection });
            const result = joinCoreContracts(plan, interpretation);
            await args.validateResult?.(result);
            proposed = result.workflow.roles.map(entry => entry.role);
            return result;
          }
          if (promptVariant === 'staged_outcomes') {
            try {
              const extraction = await execute({ ...args, outputSchema: outcomeExtractionSchema, validateResult: undefined, onValidationRejection });
              extractedOutcomes = extraction.outcomes;
              input = withExtractedOutcomes(args.input, extraction);
            } catch (error) {
              trialSignal.throwIfAborted();
            }
            outcomePhase = 'select';
          }
          if (promptVariant === 'consensus') {
            const candidates = [], snapshots = [];
            let lastError;
            for (const offset of [0, 1009, 2017]) {
              activeSeed = (seed + offset) % 2147483648;
              try {
                const candidate = await execute({ ...args, config: { ...args.config,
                  override: { ...args.config.override, seed: activeSeed } }, onValidationRejection });
                candidates.push(candidate);
                snapshots.push({ rawRoles, rawShape });
                consensusTrace.push({ seed: activeSeed, roles: candidate.workflow.roles.map(entry => entry.role),
                  clarification: Boolean(candidate.clarification_questions.length) });
              } catch (error) {
                trialSignal.throwIfAborted();
                lastError = error;
                consensusTrace.push({ seed: activeSeed, error: error.code ?? error.name });
              }
            }
            activeSeed = seed;
            if (!candidates.length) throw lastError;
            const result = selectCoreConsensus(candidates);
            ({ rawRoles, rawShape } = snapshots[candidates.indexOf(result)]);
            proposed = result.workflow.roles.map(entry => entry.role);
            return result;
          }
          const diagnosticOptions = (suite.startsWith('history_') || useModelProfile) && typeof validateCore === 'function' ? {
            validateResult: async value => {
              try { return await validateCore(value); }
              catch (error) {
                policyDiagnostics.push({ code: error.code ?? error.name, message: String(error.message).slice(0, 160) });
                throw error;
              }
            },
          } : {};
          let result = await execute({ ...args, input, ...decisionOptions, ...options, ...diagnosticOptions, onValidationRejection });
          if (promptVariant === 'outcome') result = removeOutcomeNotes(result);
          if (promptVariant === 'decision') result = convertCoreDecision(result, decisionCatalog, config.workflow_settings.max_workflow_roles);
          if (promptVariant === 'role_id' || promptVariant === 'compact_ids') result = expandRoleIds(result, roleIdCatalog);
          if (promptVariant === 'role_strings') result = expandRoleIds({ ...result, workflow: { ...result.workflow,
            roles: result.workflow.roles.map(role => ({ role })) } }, roleIdCatalog);
          if (promptVariant === 'work_gate') result = applyWorkGate(result);
          if (promptVariant === 'position_plan') result = expandPositionPlan(result, positionCatalog);
          proposed = result.workflow?.roles?.map(r => r.role) ?? null;
          return result;
        };
        const app = createWorkflowExecutionApplication({ countTokens,
          ...(virtualWorkspace ? { prepareRoleInput: async ({ input }) => virtualWorkspace.input(input) } : {}),
          executeRole: async args => {
            trialWindow.check();
            const modes = args.input?.interpretation?.modes ?? [];
              const eligible = Boolean(secondaryName && secondaryRoles.includes(args.role.id)
                && (!secondaryModes.length || secondaryModes.some(mode => modes.includes(mode))));
              const routing = calibration && eligible ? selectExperimentalRoute({ calibration, roleId: args.role.id,
                modes, baselineId: name, candidateId: secondaryName }) : null;
              activeSecondary = eligible && (!calibration || routing?.modelId === secondaryName);
            const started = performance.now(), model = activeSecondary ? secondaryName : name;
            let completed = false;
            try {
              const result = await executeSelectedRole(args);
              completed = true;
              return result;
            } finally {
                routeTrace.push({ role: args.role.id, modes: args.input?.interpretation?.modes ?? [], model,
                  ...(routing ? { routing_reason: routing.reason } : {}),
                completed, elapsed_ms: Math.round(performance.now() - started) });
              activeSecondary = false;
            }
          }, validateStageResult: virtualWorkspace?.validate ?? (async () => { throw new Error('Workspace effects forbidden during design evaluation.'); }),
        commitStageResult: virtualWorkspace?.commit ?? (async () => { throw new Error('Workspace effects forbidden during design evaluation.'); }),
        saveTask: async task => {
          if (task.workflow?.core_configured) installed = getInstalledCoreRoles(task);
        }, saveState: async () => {}, maxWorkflowRoles: config.workflow_settings.max_workflow_roles,
        createRequestId: () => randomUUID().replaceAll('-', ''),
        now: () => new Date(), monotonicNow: () => performance.now() });
        const task = createSessionTaskTemplate({ sessionId: 'session-evaluation', workspaceDirectory: 'synthetic', roleContracts: config.role_contracts, locale: {} });
        try {
          const execution = await app({ sessionId: 'session-evaluation', task, request: item.goal, signal: trialSignal,
            conversationMessages: suite.startsWith('history_') || suite.startsWith('primary_') || suite.startsWith('reliability_') ? item.conversationMessages
              : suite.startsWith('scenario_') ? (item.config.conversationMessages ?? []) : [],
            config: { protocol: backend === 'llama-cpp' ? 'openai-chat-completions' : 'koboldcpp',
              ...(backend === 'llama-cpp' ? { local_backend: 'llama-cpp' } : {}),
              model_id: backend === 'llama-cpp' ? 'evaluation' : useModelProfile ? path.basename(relative) : 'local',
              streaming_enabled: false, json_retry_limit: config.json_retry_limit ?? 0,
              ...((suite.startsWith('scenario_') || suite.startsWith('primary_') || suite.startsWith('history_')) ? structuredClone(item.config) : {}),
              core_generation_policy: generationPolicy === 'product' ? (config.core_generation_policy ?? 'configured')
                : generationPolicy === 'candidate' || generationPolicy === 'greedy' ? 'structured' : 'configured',
              core_workflow_enabled: suite.startsWith('scenario_') ? (item.config.coreEnabled ?? true) : true,
              generation_profiles: withEvaluationRoleTemperatures({ ...config.generation_profiles, enabled: profilePolicy === 'adaptive' },
                useModelProfile ? path.basename(relative) : 'local', roleTemperatures),
              user_output_language: (suite.startsWith('general_') || suite.startsWith('reliability_') || executeAnswers) && item.language === 'en' ? 'English' : 'Japanese',
              override: { ...config.koboldcpp.request_parameters, context_size: 8192, seed } } });
          if (executeAnswers) answer = execution.response_text ?? null;
        } catch (error) {
          if (error !== stopAfterDesign) {
            signal.throwIfAborted(); code = error.code ?? error.name;
            const match = /^\$(\.(?:result|role_text|workflow|roles|role|display_name|clarification_questions|id|question|\[\d+\])+): (required property is missing|additional property is not allowed|expected (?:string|object|array)|string is shorter than minLength|array is shorter than minItems|array exceeds maxItems|value is not in enum)$/u.exec(error.message ?? '');
            if (match) schemaError = { path: match[1], reason: match[2] };
          }
        }
        const row = { phase: 'trial', model: name, model_sha256: expectedHash, case_id: item.key, split: item.split, intent: item.intent, seed,
          expected: item.expected_roles, raw_roles: rawRoles, proposed_roles: proposed, installed_roles: installed,
          raw: scoreCoreRoles(item.expected_roles, rawRoles), installed: installed ? scoreCoreRoles(item.expected_roles, installed) : null,
          calls, elapsed_ms: Math.round(performance.now() - started), code, blocked_role: blockedRole,
            rejections, raw_shape: rawShape, schema_error: schemaError, route_trace: routeTrace,
          ...((suite.startsWith('reliability_') || suite.startsWith('primary_')) ? { order_edges: item.order_edges,
            dependency_exact: scoreCoreDependencies(item.expected_roles, item.order_edges, installed) } : {}),
          ...(promptVariant === 'consensus' ? { consensus_trace: consensusTrace } : {}),
          ...(['grounded_roles', 'grounded_roles_keep'].includes(promptVariant) ? { grounded_trace: groundedTrace } : {}),
          ...(['staged_outcomes', 'outcome_map'].includes(promptVariant) ? { extracted_outcomes: extractedOutcomes } : {}),
          ...(executeAnswers ? { answer, usage } : {}),
          ...(virtualWorkspace ? { synthetic_workspace: virtualWorkspace.snapshot(),
            workspace_check: checkCoreSyntheticWorkspace(item.key, virtualWorkspace.snapshot()) } : {}),
          ...((suite.startsWith('scenario_') || suite.startsWith('primary_')) ? { rubric: item.rubric } : {}),
          ...(suite.startsWith('history_') ? { rubric: item.rubric, policy_diagnostics: policyDiagnostics,
            ...(item.factChecks ? { fact_check: checkCoreAnswerFacts(answer, item.factChecks.checks, item.factChecks.allowedNumbers) } : {}) } : {}),
          ...(['history_long', 'history_ops'].includes(suite) ? { selection_trace: selectionTrace } : {}),
          ...(useModelProfile && !suite.startsWith('history_') ? { policy_diagnostics: policyDiagnostics } : {}),
          ...(process.env.CORE_HISTORY_CASE_INDICES || ['history_style', 'history_ops'].includes(suite) ? { quality_trace: qualityTrace } : {}),
          ...(suite === 'history_verification' ? { verification_trace: verificationTrace } : {}),
          ...(['history_style', 'history_order', 'history_ops'].includes(suite) ? { style_trace: styleTrace } : {}),
          ...(suite === 'history_ops' ? { operation_check: checkRoleplayOperation(answer,
            styleTrace.findLast(entry => entry.role === 'answer')?.presentation?.segments, item.operationChecks) } : {}),
          ...(suite.startsWith('answer_') ? { fact_check: checkCoreAnswerFacts(answer, item.checks, item.allowedNumbers) } : {}),
          ...(suite.startsWith('primary_') && item.factChecks ? { fact_check: checkCoreAnswerFacts(answer, item.factChecks.checks, item.factChecks.allowedNumbers) } : {}) };
        trials.push(row); await record(row);
      }
    } finally {
      if (secondaryChild) { await portApi.stopProcess(secondaryChild); secondaryChild = null; secondaryPort = null; }
      if (child) { await portApi.stopProcess(child); child = null; }
    }
  }
  await verifySources();
  // 単一シードは探索用として集計し、複数シード安定性は判定しない。
  const summary = seeds.length === 1 ? { trials: trials.length,
    installed_exact: trials.filter(row => row.installed?.exact).length,
    raw_exact: trials.filter(row => row.raw?.exact).length,
    not_installed: trials.filter(row => !row.installed).length, stable_exact: null }
    : summarizeCoreTrials(trials, seeds);
  if (suite.startsWith('reliability_') || suite.startsWith('primary_')) summary.dependency_exact = trials.filter(row => row.dependency_exact).length;
  if (suite === 'history_ops') {
    summary.operation_checks = Object.fromEntries(names.map(model => {
      const rows = trials.filter(row => row.model === model);
      return [model, { passed: rows.filter(row => row.operation_check?.passed).length,
        failed: rows.filter(row => row.operation_check && !row.operation_check.passed).length,
        missing: rows.filter(row => row.operation_check === null).length }];
    }));
  }
  const factualTrials = trials.filter(row => Object.hasOwn(row, 'fact_check'));
  if (factualTrials.length) {
    summary.fact_checks = Object.fromEntries([...new Set(factualTrials.map(row => row.model))].map(model => {
      const rows = factualTrials.filter(row => row.model === model);
      return [model, { passed: rows.filter(row => row.fact_check === true).length,
        failed: rows.filter(row => row.fact_check === false).length, missing: rows.filter(row => row.fact_check === null).length }];
    }));
  }
  await record({ phase: 'complete', calls: totalCalls, summary });
  console.log(JSON.stringify({ ledger, ...summary }));
} catch (error) {
  await record({ phase: 'interrupted', code: error.code ?? error.name });
  throw error;
} finally {
  clearTimeout(deadlineTimer);
  if (secondaryChild) await portApi.stopProcess(secondaryChild);
  if (child) await portApi.stopProcess(child);
  process.removeListener('SIGINT', abort); process.removeListener('SIGTERM', abort);
}
