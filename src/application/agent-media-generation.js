import { agentMediaCatalog, validateAgentMediaRequest } from '../domain/agent-media-request.js';
import { validateMediaOriginSession } from '../domain/media-checkpoint.js';
import { validateConversationMediaPlan } from '../domain/conversation-media-plan.js';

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
          + 'Omit unavailable optional references. Do not include paths, commands, or connection settings. Catalog: '
          + JSON.stringify(agentMediaCatalog) + '. Available managed assets: ' + JSON.stringify(assets) },
        { role: 'user', content: instruction }
      ] }, { signal });
      const content = response?.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || content.length > 64000) throw new TypeError('Invalid agent response.');
      const json = content.trim().replace(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/u, '$1');
      return validate(JSON.parse(json));
    },
    async proposePlan(instruction, { signal, originSession, recentConversation = [], visual = [], types = [], needsReferences = false } = {}) {
      if (typeof instruction !== 'string' || !instruction.trim() || instruction.length > 16000) throw new TypeError('Invalid media instruction.');
      const config = await getConfig();
      signal?.throwIfAborted();
      const assets = await getAssets({ signal, originSession, instruction, types, needsReferences });
      signal?.throwIfAborted();
      const response = await complete(config, { stream: false, temperature: 0.2, max_tokens: 8192, messages: [
        { role: 'system', content: 'Interpret the ordinary user request and plan all requested local media generation or processing tasks. '
          + 'Return JSON only: {"items":[{"name":"display name","request":{"type":"image","settings":{}},"bindings":[]}]}. '
          + 'Use the required and optional fields in the catalog. Include only requested operations. Honor all specified parameters. '
          + 'For image generation, use the catalog image sampling values when the user does not specify them. '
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
          + JSON.stringify(agentMediaCatalog) + '. Available assets: ' + JSON.stringify(assets)
          + '. Visual outputs: ' + JSON.stringify(visual) },
        { role: 'user', content: JSON.stringify({ instruction, recentConversation }) }
      ] }, { signal });
      const content = response?.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || content.length > 64000) throw new TypeError('Invalid media plan response.');
      const json = content.trim().replace(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/u, '$1');
      return validateConversationMediaPlan(JSON.parse(json), { validate, assets, visual });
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
