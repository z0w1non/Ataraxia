import { agentMediaCatalog, validateAgentMediaRequest } from '../domain/agent-media-request.js';
import { validateMediaOriginSession } from '../domain/media-checkpoint.js';
import { validateConversationMediaPlan } from '../domain/conversation-media-plan.js';
import { inheritConversationMediaSettings } from '../domain/conversation-media-settings.js';
import { inheritOtherMediaSettings } from '../domain/conversation-other-media-settings.js';

// 会話計画では画面から継承できる値を必須にしない。
function conversationCatalog() {
  const catalog = structuredClone(agentMediaCatalog);
  for (const type of ['image', 'video', 'effect']) {
    const entry = catalog[type];
    entry.optional ??= {};
    for (const key of Object.keys(entry.required)) {
      if (key === 'prompt') continue;
      entry.optional[key] = entry.required[key]; delete entry.required[key];
    }
  }
  catalog.music = { required: { music: { prompt: 'description' } }, optional: {
    music: { duration: '4..60', bpm: '60..180', key: '48..72', mode: 'major|minor', style: 'ambient|acoustic|electronic',
      seed: 'unsigned integer', volume: '0..0.8', loop: 'boolean' }, part: 'mix|harmony|bass|melody', vocal: agentMediaCatalog.music.optional.vocal } };
  catalog.speech = { required: { segments: [{ text: 'speech text' }] }, optional: {
    segments: [{ speaker: 'integer', pauseMs: '0..5000', backend: 'voicevox|windows',
      settings: { speed: '0.5..2', pitch: '-0.15..0.15', intonation: '0..2', volume: '0..2' }, morph: 'optional {target,rate}' }],
    processing: { trimSilence: 'boolean', noiseGate: 'boolean', normalize: 'boolean' } } };
  catalog.composition = { required: { scenes: [{ source: 'image or video checkpoint' }] }, optional: {
    width: '640|1280|1920', height: '360|720|1080 matching width', scenes: [{ start: 'seconds', duration: 'seconds' }],
    audio: [{ source: 'audio checkpoint', start: 'seconds', gain: '0..2' }], subtitles: agentMediaCatalog.composition.optional.subtitles } };
  catalog['audio-mix'] = { required: { tracks: [{ source: 'audio checkpoint' }] }, optional: {
    normalize: 'boolean', tracks: [{ offsetMs: '0..600000', gain: '0..2', loopMs: 'optional milliseconds' }] } };
  catalog['video-edit'] = { required: { source: 'video checkpoint', edit: 'object' }, optional: {
    edit: 'start, end, speed, crop {x,y,width,height}, ranges [{start,end}], scale {width,height}, fps, subtitles [{start,end,text}]' } };
  return catalog;
}

// エージェントの提案を検証し、実行は呼び出し元の確認済み経路に委ねる。
export function createAgentMediaGeneration({ validateImage, getConfig, complete, execute, executeQuality, getAssets = async () => ({}) } = {}) {
  if (![validateImage, getConfig, complete, execute, getAssets].every(port => typeof port === 'function')) {
    throw new TypeError('Agent media ports are required.');
  }
  const validate = request => validateAgentMediaRequest(request, { validateImage });
  return Object.freeze({
    async describeConnection() {
      const config = await getConfig();
      return { endpoint: config.api_server, model: config.model_id ?? '' };
    },
    async propose(instruction, { signal, connection } = {}) {
      if (typeof instruction !== 'string' || !instruction.trim() || instruction.length > 8000) throw new TypeError('Invalid media instruction.');
      const config = await getConfig();
      if (!connection || config.api_server !== connection.endpoint || (config.model_id ?? '') !== connection.model) {
        throw new Error('Agent connection changed.');
      }
      signal?.throwIfAborted();
      const assets = await getAssets();
      signal?.throwIfAborted();
      const response = await complete(config, { stream: false, temperature: 0.2, max_tokens: 4096, messages: [
        { role: 'system', content: 'Create one local media generation request for the user. Return only JSON with keys type and settings. '
          + 'Choose a type and use its required fields and applicable optional fields from this catalog. '
          + 'Use user-specified values when provided. Do not invent existing asset IDs or hashes. '
          + 'For image and video omit promptPolicy unless the user explicitly requests replacing or disabling common prompts. Specify the requested side and a reason quoting the request. '
          + 'Omit unavailable optional references. Do not include paths, commands, or connection settings. Catalog: '
          + JSON.stringify(agentMediaCatalog) + '. Available managed assets: ' + JSON.stringify(assets) },
        { role: 'user', content: instruction }
      ] }, { signal });
      const content = response?.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || content.length > 64000) throw new TypeError('Invalid agent response.');
      const json = content.trim().replace(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/u, '$1');
      return validate(JSON.parse(json));
    },
    async proposePlan(instruction, { signal, originSession, recentConversation = [], visual = [], types = [], needsReferences = false, mediaSettings } = {}) {
      if (typeof instruction !== 'string' || !instruction.trim() || instruction.length > 16000) throw new TypeError('Invalid media instruction.');
      const config = await getConfig();
      signal?.throwIfAborted();
      const assets = await getAssets({ signal, originSession, instruction, types, needsReferences });
      signal?.throwIfAborted();
      const response = await complete(config, { stream: false, temperature: 0.2, max_tokens: 8192, messages: [
        { role: 'system', content: 'Interpret the ordinary user request and plan all requested local media generation or processing tasks. '
          + 'For image and video omit modelId, width, height, steps, cfg, seed, negative and frames unless deliberately overriding a setting to satisfy the request. '
          + 'For image and video omit promptPolicy unless the user explicitly asks to replace or disable common prompts. Specify only the requested side, with a reason quoting the request. Never override common prompts on your own. '
          + 'For qualitative requests such as portrait orientation you may choose explicit dimensions. The application supplies omitted settings. '
          + 'For music, speech, effects, video editing, composition and audio mixing omit settings that do not need overriding. '
          + 'The application supplies omitted screen settings. Always provide requested content, sources and timing. '
          + 'Return JSON only: {"items":[{"name":"display name","request":{"type":"image","settings":{}},"bindings":[]}]}. '
          + 'Use the required and optional fields in the catalog. Include only requested operations. Honor all specified parameters. '
          + 'Use screen settings for unspecified image sampling values. '
          + 'Write detailed image model prompts in English. Describe the requested composition and visible attributes explicitly. '
          + 'For scenery without people, describe the environment as the entire frame and include people, portraits and characters in the negative prompt. '
          + 'Preserve the requested subjects and exclusions. Do not add unrequested people or subjects. '
          + 'Use available model IDs and references only. Do not invent IDs or hashes. Never silently omit requested editing, control, or source material. '
          + 'For a dependency on a previous output omit its target field and add a binding {"field":"video.image","from":0} '
          + 'or {"field":"video.image","visual":0} for a visual output. Indices are zero based and must refer to earlier items. '
          + 'Allowed binding fields are image.parentId, image.control.imageId, video.image, video.endImage, video.continueVideo, '
          + 'video.transform.source, video.lipSync.audio, upscale.imageId, background-removal.imageId, video-edit.source, '
          + 'composition.scenes.0.source, composition.audio.0.source, audio-mix.tracks.0.source, '
          + 'audio-separation.source, audio-separation.reference, audio-separation.interference (replace 0 with array index). '
          + 'For nested bindings include the surrounding object and its other settings. For image editing include edit and denoise. '
          + 'For OpenPose described in words, set request.settings.control.id to controlnet-openpose-sdxl, omit imageId, '
          + 'and add an item-level pose array of people with normalized 0..1 joint pairs. Joint names are '
          + 'nose, neck, rightShoulder, rightElbow, rightWrist, leftShoulder, leftElbow, leftWrist, rightHip, rightKnee, rightAnkle, '
          + 'leftHip, leftKnee, leftAnkle, rightEye, leftEye, rightEar, leftEar. Do not add pose for other ControlNets. '
          + 'Only when quality evaluation and retries are requested for image or speech, add item-level quality with maxAttempts (1..4), '
          + 'maxElapsedMs (1000..1200000), and optional maxResourceUnits. '
          + 'Do not include paths, commands or connection settings. If a requested source is unavailable return an empty items array. Catalog: '
          + JSON.stringify(mediaSettings ? conversationCatalog() : agentMediaCatalog) + '. Available assets: ' + JSON.stringify(assets)
          + '. Visual outputs: ' + JSON.stringify(visual) },
        { role: 'user', content: JSON.stringify({ instruction, recentConversation }) }
      ] }, { signal });
      const content = response?.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || content.length > 64000) throw new TypeError('Invalid media plan response.');
      const json = content.trim().replace(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/u, '$1');
      const plan = JSON.parse(json);
      if (mediaSettings && Array.isArray(plan?.items)) {
        plan.items = plan.items.map(item => {
          if (!['image', 'video'].includes(item?.request?.type)) {
            const type = item?.request?.type;
            if (!mediaSettings[type]) return item;
            return { ...item, request: { ...item.request,
              settings: inheritOtherMediaSettings(type, item.request.settings, mediaSettings[type]) } };
          }
          const overrides = item.request.settings ?? {};
          const settings = inheritConversationMediaSettings(item.request.type, overrides, mediaSettings);
          // 参照画像を指定した計画は A14B の画像入力方式を使う。
          if (settings.wanA14b && !Object.hasOwn(overrides, 'wanA14b')
              && (settings.image || item.bindings?.some(binding => binding.field === 'video.image'))) {
            settings.wanA14b = { ...settings.wanA14b, mode: 'i2v' };
          }
          return { ...item, request: { ...item.request, settings } };
        });
      }
      return validateConversationMediaPlan(plan, { validate, assets, visual });
    },
    async run(request, { signal, originSession, onStage } = {}) {
      const checked = validate(request);
      signal?.throwIfAborted();
      return execute(checked, { signal, originSession: validateMediaOriginSession(originSession), ...(onStage ? { onStage } : {}) });
    },
    async runQuality(request, quality, { signal, originSession, onStage } = {}) {
      if (typeof executeQuality !== 'function') throw new Error('Quality generation unavailable.');
      const checked = validate(request);
      signal?.throwIfAborted();
      return executeQuality(checked, quality, { signal, originSession: validateMediaOriginSession(originSession), ...(onStage ? { onStage } : {}) });
    },
    validate
  });
}
