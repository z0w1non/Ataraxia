import path from 'node:path';
import { readFile, readdir, stat } from 'node:fs/promises';
import { createServer } from 'node:net';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';
import { createKoboldCppProcessApplication } from '../src/application/koboldcpp-process-application.js';
import { createKoboldCppBackendLifecycle } from '../src/application/koboldcpp-backend-lifecycle.js';
import { createKoboldCppProcessPort } from '../src/platform/koboldcpp-process-port.js';
import { createLlamaCppLaunchPlan } from '../src/domain/llama-cpp-launch.js';
import { createLlamaCppReleaseAsset } from '../src/domain/llama-cpp-release.js';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createMediaResourceCoordinator } from '../src/application/media-resource-coordinator.js';
import { createTrackedBackendCompletion } from '../src/application/tracked-backend-completion.js';
import { createCompletionHttpAdapter } from '../src/platform/completion-http-adapter.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { nvidiaCapacityQueryArguments, parseNvidiaCapacityQuery } from '../src/platform/electron-media-gpu-inventory.js';
import { createMediaGpuLeases } from '../src/application/media-gpu-leases.js';
import { createManagedImageGeneration } from '../src/composition/managed-image-generation-runtime.js';
import { createComfyUiRuntime, createManagedComfyDeviceService } from '../src/composition/comfyui-runtime.js';
import { createPublicModelInspector } from '../src/platform/public-model-inspector.js';
import { resolveMediaModelAsset } from '../src/domain/media-backend-assets.js';
import { curatedMediaModels } from '../src/domain/curated-media-models.js';
import { createVisualIntentClassifier, createVisualAssetPlanner, validateVisualAssetPlan } from '../src/application/conversation-visual-assets.js';
import { createConversationVisualAssets } from '../src/application/conversation-visual-assets.js';
import { createConversationGenerationClassifier, createConversationMediaGeneration } from '../src/application/conversation-media-generation.js';
import { createConversationWorkflowApplication } from '../src/application/conversation-workflow-application.js';
import { createMediaModelCatalogRuntime } from '../src/composition/media-model-catalog-runtime.js';
import { createQueuedImageGeneration } from '../src/composition/queued-image-generation.js';
import { createAgentMediaGeneration } from '../src/application/agent-media-generation.js';
import { validateGeneratedImageRequest } from '../src/electron/generated-images-ipc.js';

// 既存資産を読み取り、所有するプロセスと隔離領域だけを使用する。
const mode = process.argv[2];
if (process.platform !== 'win32' || !['--run-local', '--run-legacy-intent', '--run-resident', '--run-conversation', '--plan-conversation', '--classify-matrix'].includes(mode) || process.argv.length !== 3 || !process.env.APPDATA) {
  throw new Error('Windows で診断モードを明示してください。');
}
const root = path.join(process.env.APPDATA, 'Ataraxia');
const configured = JSON.parse(await readFile(path.join(root, 'config.json'), 'utf8')).koboldcpp;
const selectedProfile = configured.connection_profiles.find(item => item.id === configured.active_connection_profile_id);
if (selectedProfile?.local_backend !== 'llama-cpp' || !path.isAbsolute(configured.paths?.model_file ?? '')) {
  throw new Error('現在の必須 llama.cpp モデルが設定されていません。');
}
const modelFile = configured.paths.model_file, modelDirectory = path.dirname(modelFile);
const imageFile = path.join(root, 'models', 'image', 'checkpoints', 'sd_xl_base_1.0.safetensors');
const run = promisify(execFile), signal = AbortSignal.timeout(900000);
const started = performance.now();
const log = (phase, details = {}) => console.log(JSON.stringify({ phase, elapsed_ms: Math.round(performance.now() - started), ...details }));
function validatePlanForDiagnostic(plan) {
  try { return validateVisualAssetPlan(plan); }
  catch (error) {
    log('invalid-visual-plan-shape', { keys: Object.keys(plan ?? {}), items: (plan?.items ?? []).map(item => ({
      kind: item?.kind, fields: Object.fromEntries(Object.entries(item ?? {}).map(([key, value]) => [key,
        value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value]))
    })) });
    throw error;
  }
}
async function snapshot(phase, details = {}) {
  const { stdout } = await run('nvidia-smi', [...nvidiaCapacityQueryArguments], { windowsHide: true, timeout: 5000, signal });
  log(phase, { gpu: parseNvidiaCapacityQuery(stdout).map(({ name, total_bytes, free_bytes }) => ({ name, total_bytes, free_bytes })), ...details });
}
const observe = createNodeMediaCapacityAdapter({ readGpuInventory: async ({ signal: s }) => {
  const { stdout } = await run('nvidia-smi', [...nvidiaCapacityQueryArguments], { windowsHide: true, timeout: 5000, signal: s });
  return { status: 'complete', devices: parseNvidiaCapacityQuery(stdout) };
} });
const checkCapacity = createMediaCapacityApplication({ observe });
const forbidden = () => { throw new Error('Installation or network acquisition is disabled.'); };
async function inspectLlama() {
  const record = JSON.parse(await readFile(path.join(root, 'llama-cpp-vulkan-installation.json'), 'utf8'));
  const asset = createLlamaCppReleaseAsset(record);
  if (asset.id !== 'llama-cpp-vulkan') throw new Error('Invalid llama build.');
  const runtime = createManagedAssetRuntime({ root: path.join(root, 'llama-cpp-runtime'), resolveAsset: () => asset,
    authorize: forbidden, checkCapacity, fetchImpl: forbidden });
  const installed = await runtime.inspect(asset.id, { signal });
  return installed ? { executablePath: path.join(installed.directory, 'llama-server.exe') } : null;
}
const assets = createManagedAssetRuntime({ root: path.join(root, 'media-backend-assets'), authorize: forbidden,
  checkCapacity, fetchImpl: forbidden });
const inspectModel = createPublicModelInspector({ resolveAsset: resolveMediaModelAsset });
const imageAsset = resolveMediaModelAsset('sdxl-base-1');
const model = curatedMediaModels().find(item => item.id === imageAsset.id);
const portServer = createServer();
await new Promise((resolve, reject) => { portServer.once('error', reject); portServer.listen(0, '127.0.0.1', resolve); });
const port = portServer.address().port;
await new Promise((resolve, reject) => portServer.close(error => error ? reject(error) : resolve()));
const settings = { active_connection_profile_id: 'diagnostic', connection_profiles: [{ ...selectedProfile, id: 'diagnostic', port }],
  paths: { model_file: modelFile, model_directories: [modelDirectory] }, request_parameters: { context_size: configured.request_parameters.context_size },
  llama_cpp: { build: 'vulkan', startup_parameters: [] } };
const ports = createKoboldCppProcessPort({ backend: 'llama-cpp' });
const processApp = createKoboldCppProcessApplication({ pathApi: path, ...ports,
  getInstallation: inspectLlama, getSettings: async () => settings,
  createLaunchPlan: options => createLlamaCppLaunchPlan(options),
  inspectModelFile: async file => { const info = await stat(file); return { isFile: info.isFile(), isSymbolicLink: info.isSymbolicLink() }; },
  writeLog: async event => { log(event.event, { pid: event.pid ?? null, code: event.code ?? null }); } });
const raw = createKoboldCppBackendLifecycle({ id: 'llama-cpp', processApplication: processApp,
  inspectInstallation: inspectLlama, authorize: async () => true });
let policy = 'automatic';
const coordinator = createMediaResourceCoordinator({ getPolicy: () => policy, getIntent: () => 'fixed', confirm: async () => false,
  onRestoreFailure: error => log('restore-failed', { code: error.code ?? error.name }) });
const backend = coordinator.wrapBackend(raw);
const send = createTrackedBackendCompletion({ getBackend: () => backend, assertAvailable: coordinator.assertConversationAvailable,
  sendCompletion: createCompletionHttpAdapter({ timeoutMs: 120000 }) });
const textConfig = { api_server: `http://127.0.0.1:${port}`, generate_path: '/v1/chat/completions',
  protocol: 'openai-chat-completions', local_backend: 'llama-cpp' };
const complete = async () => {
  const response = await send(textConfig,
    { model: selectedProfile.model_id, stream: false, max_tokens: 32, temperature: 0, messages: [{ role: 'user', content: 'Reply with the word ready.' }] }, { signal });
  if (!response.choices?.[0]?.message?.content) throw new Error('Text response missing.');
};
const isolated = createTestUserDataEnvironment(process.cwd());
let manager, safeToClean = false;
try {
  await snapshot('initial', { model: path.basename(modelFile), context: settings.request_parameters.context_size, build: 'vulkan' });
  if (mode === '--run-conversation' || mode === '--plan-conversation' || mode === '--classify-matrix') {
    if (mode === '--run-conversation' && (!await inspectModel('sdxl-base-1', path.dirname(imageFile), { signal }) || !await assets.inspect('comfyui-nvidia', { signal }))) {
      throw new Error('Verified local image assets unavailable.');
    }
    const catalog = createMediaModelCatalogRuntime({ directory: isolated.root,
      managedDirectory: path.join(isolated.root, 'models'), authorize: async () => true,
      resolveCuratedLocation: async id => id === 'sdxl-base-1' ? imageFile : null });
    const managerWorkspace = path.join(isolated.root, 'comfyui-image-workspace');
    manager = createManagedComfyDeviceService({ selectGpu: async () => {
      const capacity = await checkCapacity({ phase: 'generation', paths: { destination: isolated.root, temporary: isolated.root },
        requirements: { ram_bytes: 1024 ** 3, vram_bytes: 1024 ** 3, storage_bytes: 64 * 1024 ** 2, temporary_bytes: 0 } }, { signal });
      if (capacity.status !== 'available' || !capacity.gpu_ids?.[0]) throw new Error('GPU capacity unavailable.');
      return capacity.gpu_ids[0];
    }, createRuntime: gpuId => createComfyUiRuntime({ installer: assets, workspace: managerWorkspace,
      authorize: async () => true, processPorts: { gpuId } }) });
    const imageRuntime = createManagedImageGeneration({ directory: isolated.root, catalog, installer: assets,
      backendManager: manager, checkCapacity, gpuLeases: createMediaGpuLeases({ checkCapacity }), resourceCoordinator: coordinator,
      authorizeBackend: async () => true, authorizeOrigin: async () => true });
    const images = createQueuedImageGeneration({ directory: isolated.root, images: imageRuntime, concurrency: 4 });
    const selectModel = async () => {
      for (const candidate of (await catalog.list()).filter(item => item.capabilities.includes('image') && item.backend === 'comfyui-nvidia')) {
        const selected = await catalog.select({ mode: 'custom', modelId: candidate.id, capability: 'image', platform: 'win32',
          backends: ['comfyui-nvidia'], ram_bytes: Number.MAX_SAFE_INTEGER, vram_bytes: Number.MAX_SAFE_INTEGER });
        if (selected.model && !selected.requiresAcquisition) return candidate.id;
      }
      throw new Error('Verified image model unavailable.');
    };
    const config = { ...textConfig, model_id: selectedProfile.model_id };
    const modelComplete = async (settings, request, options = {}) => {
      const at = performance.now();
      const response = await send(settings, { ...request, model: settings.model_id }, { ...options, signal });
      log('model-completion', { duration_ms: Math.round(performance.now() - at), finish_reason: response.choices?.[0]?.finish_reason ?? null,
        content_length: response.choices?.[0]?.message?.content?.length ?? 0 });
      return response;
    };
    const modelPorts = { getConfig: async () => config, complete: modelComplete };
    const visual = createConversationVisualAssets({ propose: createVisualAssetPlanner(modelPorts), selectModel, authorize: async () => true,
      profiles: { list: async () => [], save: forbidden, getSession: forbidden, setSession: forbidden },
      background: { getScoped: forbidden, setScoped: forbidden }, registerBackground: forbidden, preparePortrait: forbidden,
      readImage: id => images.read(id), async generate(request, options) {
        try {
          const result = await images.generate(request, { ...options, onStage: (stage, progress) => {
            log('image-stage', { stage, progress: progress ?? null });
            options?.onStage?.(stage, progress);
          } });
          return { kind: 'image', id: result.id, sha256: result.sha256 };
        } catch (error) { log('image-error', { code: error.code ?? error.name, message: error.message }); throw error; }
      } });
    const agent = createAgentMediaGeneration({ validateImage: validateGeneratedImageRequest, getConfig: async () => config,
      complete: modelComplete, getAssets: async () => ({ models: (await catalog.list()).map(({ id, label, capabilities }) => ({ id, label, capabilities })),
        workflows: [], references: [], speakers: [] }),
      async execute({ type, settings }, { signal, originSession, onStage }) {
        if (type !== 'image') throw new Error('Only image generation is enabled for this diagnostic.');
        const result = await images.generate({ ...settings, originSession }, { signal, onStage: (stage, progress) => {
          log('image-stage', { stage, progress: progress ?? null });
          onStage?.(stage, progress);
        } });
        return { kind: 'image', id: result.id, sha256: result.sha256 };
      } });
    const classify = createConversationGenerationClassifier(modelPorts);
    const media = createConversationMediaGeneration({ async classify(request, options) {
      const intent = await classify(request, options); log('conversation-intent', intent); return intent;
    },
      visual, agent, createPoseReference: forbidden, authorize: async () => true });
    const workflow = createConversationWorkflowApplication({ now: () => performance.now(),
      conversationApplication: { addRequest: async () => ({ entries: [{ entry_id: 'diagnostic-request', kind: 'user_query' }] }),
        updateRequestStatus: async () => {}, addAssistantReport: async () => ({ entries: [] }) },
      executeWorkflow: forbidden, async prepareVisualAssets(input) {
        try { return await media.prepare(input); }
        catch (error) { log('conversation-plan-error', { code: error.code ?? error.name, message: error.message }); throw error; }
      }, applyVisualAssets: media });
    try {
      await backend.start();
      if (mode === '--classify-matrix') {
        const cases = [
          ['image', '海辺の画像を一枚作って'], ['video', '波が動く短い動画を作って'],
          ['music', '穏やかなピアノ曲を作って'], ['speech', '「おはようございます」を読み上げて'],
          ['effect', '短い雨音の効果音を作って'], ['none', '画像を生成する方法を教えて'],
        ];
        let failed = 0;
        for (const [expected, request] of cases) {
          const intent = await classify(request, { signal });
          const ok = expected === 'none' ? !intent.visual && !intent.media
            : expected === 'image' ? (intent.visual || intent.mediaTypes.includes('image'))
              : intent.media && intent.mediaTypes.includes(expected);
          log('classification-case', { expected, ok, intent });
          if (!ok) failed++;
        }
        if (failed) throw new Error('Classification matrix failed: ' + failed);
      } else if (mode === '--plan-conversation') {
        try {
          const plan = await media.prepare({ request: 'デフォルト設定で画像を生成して', project: 'Diagnostic', session: 'session-diagnostic', signal });
          log('conversation-plan', { onlyVisual: plan.onlyVisual, itemCount: plan.items.length });
        } catch (error) { log('conversation-plan-error', { code: error.code ?? error.name, message: error.message }); throw error; }
      } else {
      const result = await workflow({ projectName: 'Diagnostic', sessionId: 'session-diagnostic', request: '青い空の画像を作成',
        signal, onWorkflowProgress: event => log('workflow-progress', { phase: event.phase, status: event.status,
          ...(event.media ? { mediaStatus: event.media.status, stage: event.media.stage ?? null, progress: event.media.progress ?? null,
            reason: event.media.reason ?? null } : {}) }) });
      const jobs = await images.jobs();
      for (const job of jobs.filter(job => job.status === 'completed')) {
        const { bytes, metadata } = await images.read(job.result.id);
        if (!bytes.length || metadata.sha256 !== job.result.sha256) throw new Error('Saved image verification failed.');
        log('saved-image-verified', { width: metadata.width, height: metadata.height, bytes: bytes.length, sha256: metadata.sha256 });
      }
      log('conversation-result', { generated: result.response_text?.includes('生成済み') ?? false,
        jobs: jobs.map(job => ({ status: job.status })) });
      if (!result.response_text?.includes('生成済み') || !jobs.some(job => job.status === 'completed')) {
        throw new Error('Conversation image generation failed.');
      }
      }
    } finally { await images.close(); }
  } else if (mode === '--run-legacy-intent') {
    await backend.start();
    let calls = 0;
    const tracked = createTrackedBackendCompletion({ getBackend: () => backend, assertAvailable: coordinator.assertConversationAvailable,
      sendCompletion: createCompletionHttpAdapter({ timeoutMs: 120000, maxResponseBytes: 65536 }) });
    const visualPorts = { getConfig: () => textConfig, async complete(config, request, options) {
      const at = performance.now(); calls++;
      try {
        const response = await tracked(config, request, options);
        const choice = response.choices?.[0];
        log('legacy-completion', { call: calls, duration_ms: Math.round(performance.now() - at),
          content_length: choice?.message?.content?.length ?? 0,
          reasoning_length: (choice?.message?.reasoning_content ?? choice?.message?.reasoning ?? '').length,
          completion_tokens: response.usage?.completion_tokens ?? null, finish_reason: choice?.finish_reason ?? null });
        return response;
      } catch (error) {
        log('legacy-completion-failed', { call: calls, duration_ms: Math.round(performance.now() - at), code: error.code ?? error.name });
        throw error;
      }
    } };
    const request = '空の画像を作成';
    const intent = await createVisualIntentClassifier(visualPorts)(request, { signal });
    log('legacy-intent', { generate: intent.generate, requiresControl: intent.requiresControl });
    if (intent.generate) {
      const plan = await createVisualAssetPlanner(visualPorts)(request, [], { signal });
      log('legacy-plan', { onlyVisual: plan.onlyVisual, itemCount: plan.items?.length ?? 0 });
      validatePlanForDiagnostic(plan);
    }
  } else {
  if (!await inspectModel('sdxl-base-1', path.dirname(imageFile), { signal }) || !await assets.inspect('comfyui-nvidia', { signal })) {
    throw new Error('Verified local image assets unavailable.');
  }
  const installer = { inspect: (id, options) => assets.inspect(id, options) };
  const workspace = path.join(isolated.root, 'comfyui-image-workspace');
  manager = createManagedComfyDeviceService({ selectGpu: async () => {
    const capacity = await checkCapacity({ phase: 'generation', paths: { destination: isolated.root, temporary: isolated.root },
      requirements: { ram_bytes: 1024 ** 3, vram_bytes: 1024 ** 3, storage_bytes: 64 * 1024 ** 2, temporary_bytes: 0 } }, { signal });
    if (capacity.status !== 'available' || !capacity.gpu_ids?.[0]) throw new Error('GPU capacity unavailable.');
    return capacity.gpu_ids[0];
  },
    getMemoryMode: () => policy === 'low_memory' ? 'low_memory' : 'automatic',
    createRuntime: gpuId => createComfyUiRuntime({ installer, workspace, authorize: async () => true, processPorts: { gpuId } }) });
  const catalog = { select: async () => ({ model: { ...model, locations: [{ ref: imageFile }] }, requiresAcquisition: false }),
    markUsed: async () => {} };
  const images = createManagedImageGeneration({ directory: isolated.root, catalog, installer, backendManager: manager,
    checkCapacity, gpuLeases: createMediaGpuLeases({ checkCapacity }), resourceCoordinator: coordinator,
    authorizeBackend: async () => true, authorizeOrigin: async () => true });
  for (policy of mode === '--run-resident' ? ['automatic'] : ['automatic', 'generation_first']) {
    if (mode === '--run-resident') await manager.start();
    await backend.start();
    await complete();
    await snapshot('text-ready', { policy, state: backend.getLifecycleStatus().state });
    let imagePrompt = 'A simple blue ceramic cup on a table';
    if (mode === '--run-resident') {
      const visualPorts = { getConfig: () => textConfig, complete: send };
      const request = '空の画像を作成';
      const intent = await createVisualIntentClassifier(visualPorts)(request, { signal });
      if (!intent.generate) throw new Error('Visual intent was not detected.');
      const plan = await createVisualAssetPlanner(visualPorts)(request, [], { signal });
      const items = validatePlanForDiagnostic(plan);
      log('conversation-plan-shape', { onlyVisual: plan.onlyVisual ?? null, kinds: items.map(item => item.kind) });
      if (!plan.onlyVisual || items.length !== 1 || items[0].kind !== 'image') throw new Error('Invalid visual plan.');
      imagePrompt = items[0].prompt;
      log('conversation-plan-ready');
      await snapshot('both-backends-ready', { textState: backend.getLifecycleStatus().state, imageState: manager.status().state });
      await complete();
      log('text-complete-with-comfy-resident');
    }
    try {
      const result = await images.generate({ modelId: 'sdxl-base-1', prompt: imagePrompt,
        negative: '', width: 768, height: 768, steps: 16, cfg: 6, seed: 123 }, { signal,
        reportStage: async stage => snapshot('image-stage', { policy, stage, textState: backend.getLifecycleStatus().state }) });
      log('image-complete', { policy, width: result.width, height: result.height });
    } catch (error) {
      log('image-failed', { policy, code: error.code ?? error.name, checks: error.assessment?.checks?.map(({ kind, status }) => ({ kind, status })) });
    }
    await snapshot('after-image', { policy, state: backend.getLifecycleStatus().state });
    if (backend.getLifecycleStatus().state === 'waiting') { await complete(); log('text-after-image', { policy }); }
    if (mode === '--run-resident') await manager.stop();
    await backend.stop();
  }
  }
} finally {
  try { await manager?.close(); await backend.stop(); safeToClean = true; }
  finally { if (safeToClean) isolated.cleanup(); else log('retained-owned-workspace', { path: isolated.root }); }
}
