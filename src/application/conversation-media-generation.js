import { mediaOutputKind, resolveConversationMediaItem } from '../domain/conversation-media-plan.js';
import { validateMediaCheckpoint } from '../domain/media-checkpoint.js';

export function createConversationGenerationClassifier({ getConfig, complete }) {
  return async (request, { signal, recentConversation = [] } = {}) => {
    const config = await getConfig();
    signal?.throwIfAborted();
    const response = await complete(config, { stream: false, temperature: 0, max_tokens: 512, messages: [
      { role: 'system', content: 'Interpret the user request in ordinary language. Decide whether they ask to generate or process local media now. '
        + 'Return JSON only: {"visual":false,"media":true,"onlyGeneration":true,"requiresControl":false,"requiresReference":false,"backgroundScopes":["session"],"mediaTypes":["image"]}. '
        + 'visual means background or character artwork that must be saved to settings or profiles. media means any additional image, image editing, '
        + 'video, music, speech or sound effect generation, processing an existing image, video editing, audio mixing or composition. '
        + 'Return mediaTypes as an array of requested additional operation types from image, video, music, speech, effect, upscale, background-removal, video-edit, audio-mix, audio-separation, composition. '
        + 'Do not classify questions, examples or code as generation. onlyGeneration is true if the whole request consists of generation or applying its results. '
        + 'For visual requests include project or global in backgroundScopes only when explicitly requested. '
        + 'requiresControl describes requested ControlNet guidance. requiresReference means editing or using an existing or generated source. '
        + 'Both visual and media may be true for distinct requested outputs. '
        + 'Include mediaTypes even when empty.' },
      { role: 'user', content: JSON.stringify({ request, recentConversation }) }
    ] }, { signal });
    const content = response?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.length > 4096) throw new TypeError('Invalid generation intent.');
    const intent = JSON.parse(content.trim().replace(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/u, '$1'));
    if (![intent?.visual, intent?.media, intent?.onlyGeneration, intent?.requiresControl, intent?.requiresReference].every(value => typeof value === 'boolean')
        || !Array.isArray(intent.backgroundScopes) || intent.backgroundScopes.some(scope => !['session', 'project', 'global'].includes(scope))
        || !Array.isArray(intent.mediaTypes) || intent.mediaTypes.some(type => !['image', 'video', 'music', 'speech', 'effect',
          'upscale', 'background-removal', 'video-edit', 'audio-mix', 'audio-separation', 'composition'].includes(type))) {
      throw new TypeError('Invalid generation intent.');
    }
    return intent;
  };
}

// 会話からの生成は専用画面と同じ検証・保存経路を使用する。
export function createConversationMediaGeneration({ classify, visual, agent, createPoseReference, authorize, notify = () => {} }) {
  if (![classify, visual?.prepare, visual, agent?.proposePlan, agent?.run, createPoseReference, authorize, notify]
    .every(port => typeof port === 'function')) throw new TypeError('Conversation generation ports are required.');
  async function prepare(input) {
    const { request, project, session, signal, recentConversation = [] } = input;
    const intent = await classify(request, { signal, recentConversation });
    if (!intent.visual && !intent.media) return { items: [], onlyVisual: false };
    if (await authorize({ project, session }) !== true) throw new Error('Conversation media origin is not authorized.');
    const visualPlan = intent.visual ? await visual.prepare({ ...input, intent: {
      generate: true, requiresControl: intent.requiresControl, deferControlCheck: intent.media,
      requiresReference: intent.requiresReference, backgroundScopes: intent.backgroundScopes
    } }) : { items: [] };
    const media = intent.media ? await agent.proposePlan(request, { signal, originSession: { project, session }, recentConversation,
      types: intent.mediaTypes, needsReferences: intent.requiresReference,
      visual: visualPlan.items.map(({ kind, name }) => ({ kind, name })) }) : [];
    if (visualPlan.items.some(item => !['background', 'character'].includes(item.kind))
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
    return { items, onlyVisual: intent.onlyGeneration, visualPlan, media };
  }
  async function apply(input) {
    const { plan, project, session, signal, onProgress } = input;
    const originSession = { project, session }, results = [], refs = [];
    signal?.throwIfAborted();
    if (await authorize(originSession) !== true) throw new Error('Conversation media origin is not authorized.');
    try {
      const visualResults = plan.visualPlan.items.length ? await visual({ ...input, plan: plan.visualPlan }) : [];
      results.push(...visualResults);
      const visualRefs = visualResults.map(item => item.status === 'failed' ? null : item.reference);
      for (const [index, item] of plan.media.entries()) {
        signal?.throwIfAborted();
        onProgress?.({ current: plan.visualPlan.items.length + index + 1, total: plan.items.length, name: item.name });
        try {
          if (await authorize(originSession) !== true) throw new Error('Conversation media origin changed.');
          let poseReference;
          if (item.pose) {
            const { width, height } = item.request.settings;
            poseReference = await createPoseReference(item.pose, width, height, { signal });
          }
          const request = resolveConversationMediaItem(item, refs, visualRefs, poseReference);
          const qualityResult = item.quality ? await agent.runQuality(request, item.quality, { signal, originSession }) : null;
          const reference = item.quality ? qualityResult?.reference : await agent.run(request, { signal, originSession });
          const checked = validateMediaCheckpoint('reference', reference);
          if (checked.kind !== mediaOutputKind(request.type)) throw new Error('Invalid media result kind.');
          refs.push(checked);
          results.push({ kind: 'media', name: item.name + (qualityResult ? '（品質評価 ' + qualityResult.status + '）' : ''), status: 'generated', reference: checked });
        } catch (error) {
          signal?.throwIfAborted();
          refs.push(null);
          results.push({ kind: 'media', name: item.name, status: 'failed' });
        }
      }
      return results;
    } finally { notify(); }
  }
  return Object.assign(apply, { prepare });
}
