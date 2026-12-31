import { mediaCapacityFailureReason } from '../domain/media-capacity.js';
import { mediaOutputKind, resolveConversationMediaItem } from '../domain/conversation-media-plan.js';
import { validateMediaCheckpoint } from '../domain/media-checkpoint.js';
import { completeVisualJson } from './conversation-visual-assets.js';

// 単独の明示的な画像作成依頼は会話の追加実行を必要としない。
export function isDirectImageRequest(request) {
  return typeof request === 'string' && request.length <= 200
    && !/[\n\r。！？!?、]|(?:説明|解説|教えて|比較|分析|その後|続けて|してから|について)/u.test(request)
    && /^\s*[^。！？!?、\n\r]+(?:画像|イラスト|写真|絵)を(?:作成(?:して(?:ください)?)?|生成(?:して(?:ください)?)?|作って(?:ください)?|描いて(?:ください)?)\s*$/u.test(request);
}

export function createConversationGenerationClassifier({ getConfig, complete }) {
  return async (request, { signal, recentConversation = [] } = {}) => {
    signal?.throwIfAborted();
    const config = await getConfig();
    signal?.throwIfAborted();
    const intent = await completeVisualJson(complete, config, { stream: false, temperature: 0, messages: [
      { role: 'system', content: 'Interpret the user request in ordinary language. Decide whether they ask to generate or process local media now. '
        + 'Return JSON only: {"visual":false,"media":true,"onlyGeneration":true,"requiresControl":false,"requiresReference":false,"backgroundScopes":[],"mediaTypes":["image"]}. '
        + 'visual is true ONLY for artwork to be saved as a background or character profile. An ordinary generated image is media type image, '
        + 'with visual=false and media=true. Do not count the same operation twice. media includes image editing, '
        + 'video, music, speech or sound effect generation, processing an existing image, video editing, audio mixing or composition. '
        + 'Return mediaTypes as an array of requested additional operation types from image, video, music, speech, effect, upscale, background-removal, video-edit, audio-mix, audio-separation, composition. '
        + 'Do not classify questions, examples or code as generation. onlyGeneration is true if the whole request consists of generation or applying its results. '
        + 'For visual requests include project or global in backgroundScopes only when explicitly requested. '
        + 'requiresControl describes requested ControlNet guidance. requiresReference means editing or using an existing or generated source. '
        + 'Both visual and media may be true for distinct requested outputs. '
        + 'Include mediaTypes even when empty. Examples: 海辺の画像を一枚作って => visual=false, media=true, mediaTypes=["image"]. '
        + '水彩画を生成して => visual=false, media=true, onlyGeneration=true, mediaTypes=["image"]. '
        + '青い空の画像を作成 => visual=false, media=true, onlyGeneration=true, mediaTypes=["image"]. '
        + ' この画像を背景に設定して => visual=true, media=false, mediaTypes=[]. '
        + '画像を生成する方法を教えて => visual=false, media=false, mediaTypes=[].' },
      { role: 'user', content: JSON.stringify({ request, recentConversation }) }
    ] }, [1024, 4096], 4096, signal);
    if (![intent?.visual, intent?.media, intent?.onlyGeneration, intent?.requiresControl, intent?.requiresReference].every(value => typeof value === 'boolean')
        || !Array.isArray(intent.backgroundScopes) || intent.backgroundScopes.some(scope => !['session', 'project', 'global'].includes(scope))
        || !Array.isArray(intent.mediaTypes) || intent.mediaTypes.some(type => !['image', 'video', 'music', 'speech', 'effect',
          'upscale', 'background-removal', 'video-edit', 'audio-mix', 'audio-separation', 'composition'].includes(type))) {
      throw new TypeError('Invalid generation intent.');
    }
    const { visual, media, onlyGeneration, requiresControl, requiresReference, backgroundScopes, mediaTypes } = intent;
    return { visual, media, onlyGeneration, requiresControl, requiresReference, backgroundScopes, mediaTypes };
  };
}

// 会話からの生成は専用画面と同じ検証・保存経路を使用する。
export function createConversationMediaGeneration({ classify, visual, agent, createPoseReference, authorize, notify = () => {} }) {
  if (![classify, visual?.prepare, visual, agent?.proposePlan, agent?.run, createPoseReference, authorize, notify]
    .every(port => typeof port === 'function')) throw new TypeError('Conversation generation ports are required.');
  async function prepare(input) {
    const { request, project, session, signal, recentConversation = [], mediaSettings } = input;
    const intent = await classify(request, { signal, recentConversation });
    if (!intent.visual && !intent.media) return { items: [], onlyVisual: false };
    if (await authorize({ project, session }) !== true) throw new Error('Conversation media origin is not authorized.');
    const visualPlan = intent.visual ? await visual.prepare({ ...input, intent: {
      generate: true, requiresControl: intent.requiresControl, deferControlCheck: intent.media,
      requiresReference: intent.requiresReference, backgroundScopes: intent.backgroundScopes
    } }) : { items: [] };
    const media = intent.media ? await agent.proposePlan(request, { signal, originSession: { project, session }, recentConversation,
      types: intent.mediaTypes, needsReferences: intent.requiresReference, mediaSettings,
      visual: visualPlan.items.map(({ kind, name }) => ({ kind, name })) }) : [];
    if (visualPlan.items.some(item => !['image', 'background', 'character'].includes(item.kind))
        || media.some(item => !intent.mediaTypes.includes(item.request.type))
        || intent.mediaTypes.some(type => !media.some(item => item.request.type === type))) {
      throw new Error('Requested media operation is missing.');
    }
    if (intent.requiresControl && !visualPlan.items.some(item => item.control)
        && !media.some(item => item.request.settings.control)) throw new Error('Requested control is unavailable.');
    if (intent.requiresReference && !visualPlan.items.some(item => item.parentId || item.control?.imageId)
        && !media.some(item => item.bindings?.length || item.request.settings.parentId || item.request.settings.imageId
          || item.request.settings.control?.imageId || item.request.settings.image || item.request.settings.source
          || item.request.settings.tracks || item.request.settings.scenes || item.request.settings.continueVideo
          || item.request.settings.transform || item.request.settings.lipSync)) throw new Error('Requested reference is unavailable.');
    const items = [...visualPlan.items, ...media];
    if (!items.length || (intent.visual && !visualPlan.items.length) || (intent.media && !media.length)) {
      throw new Error('Requested generation sources or settings are unavailable.');
    }
    const directImage = isDirectImageRequest(request) && !intent.visual && intent.mediaTypes.length === 1 && intent.mediaTypes[0] === 'image';
    return { items, onlyVisual: intent.onlyGeneration || directImage, visualPlan, media };
  }
  async function apply(input) {
    const { plan, project, session, signal, onProgress, mediaSignalFor } = input;
    const originSession = { project, session }, results = [], refs = [];
    signal?.throwIfAborted();
    if (await authorize(originSession) !== true) throw new Error('Conversation media origin is not authorized.');
    try {
      const total = plan.items.length;
      const report = (index, type, name, stage, status = 'running', reference, progress, reason) => onProgress?.({
        current: index + 1, total, name, stage, media: { index, type, name, stage, status,
          ...(reference ? { reference } : {}), ...(Number.isInteger(progress) ? { progress } : {}), ...(reason ? { reason } : {}) }
      });
      plan.items.forEach((item, index) => {
        mediaSignalFor?.(index);
        report(index, item.request?.type ?? 'image', item.name, undefined, 'queued');
      });
      const visualResults = plan.visualPlan.items.length ? await visual({ ...input, plan: plan.visualPlan,
        onProgress: ({ current, name, stage, status, reference, progress, reason }) =>
          report(current - 1, 'image', name, stage, status, reference, progress, reason) }) : [];
      results.push(...visualResults);
      const visualRefs = visualResults.map(item => ['failed', 'cancelled'].includes(item.status) ? null : item.reference);
      for (const [index, item] of plan.media.entries()) {
        signal?.throwIfAborted();
        const jobIndex = plan.visualPlan.items.length + index;
        const jobSignal = mediaSignalFor?.(jobIndex) ?? signal;
        report(jobIndex, item.request.type, item.name, 'preparing');
        try {
          jobSignal?.throwIfAborted();
          if (await authorize(originSession) !== true) throw new Error('Conversation media origin changed.');
          let poseReference;
          if (item.pose) {
            const { width, height } = item.request.settings;
            poseReference = await createPoseReference(item.pose, width, height, { signal });
          }
          const request = resolveConversationMediaItem(item, refs, visualRefs, poseReference);
          const onStage = (stage, progress) => report(jobIndex, item.request.type, item.name, stage, 'running', undefined, progress);
          const qualityResult = item.quality ? await agent.runQuality(request, item.quality, { signal: jobSignal, originSession, onStage }) : null;
          const reference = item.quality ? qualityResult?.reference : await agent.run(request, { signal: jobSignal, originSession, onStage });
          const checked = validateMediaCheckpoint('reference', reference);
          if (checked.kind !== mediaOutputKind(request.type)) throw new Error('Invalid media result kind.');
          refs.push(checked);
          results.push({ kind: 'media', name: item.name + (qualityResult ? '（品質評価 ' + qualityResult.status + '）' : ''), status: 'generated', reference: checked });
          report(jobIndex, item.request.type, item.name, undefined, 'complete', checked);
        } catch (error) {
          signal?.throwIfAborted();
          refs.push(null);
          const status = jobSignal?.aborted ? 'cancelled' : 'failed';
          results.push({ kind: 'media', name: item.name, status });
          const reason = { MEDIA_CAPACITY_UNAVAILABLE: error?.reason ?? mediaCapacityFailureReason(error?.assessment), MEDIA_RESOURCE_BUSY: 'busy',
            MEDIA_CONVERSATION_PRIORITY: 'busy', MEDIA_BACKEND_TIMEOUT: 'timeout', MEDIA_BACKEND_FAILED: 'backend' }[error?.code];
          report(jobIndex, item.request.type, item.name, undefined, status, undefined, undefined, reason ?? 'generation');
        }
      }
      return results;
    } finally { notify(); }
  }
  return Object.assign(apply, { prepare });
}
