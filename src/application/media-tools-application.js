import { createImageCaptionRequest, validateWorkspaceMedia } from '../domain/media-attachments.js';

const modelIdPattern = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/u;
const languagePattern = /^(?:auto|[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)$/u;

function profileUrl(profile) {
  const value = profile?.api_server ?? (profile?.host && profile?.port ? `http://${profile.host}:${profile.port}` : '');
  let url;
  try { url = new URL(value); } catch { throw new TypeError('A valid local model endpoint is required.'); }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/gu, '');
  const local = host === 'localhost' || host.endsWith('.localhost') || host === '::1'
    || (host.split('.').length === 4 && host.split('.').every((part) => /^\d{1,3}$/u.test(part)
      && Number(part) <= 255) && Number(host.split('.')[0]) === 127);
  if (!local || !['http:', 'https:'].includes(url.protocol) || url.username || url.password
      || url.search || url.hash) throw new TypeError('Media tools require a loopback model endpoint.');
  return url;
}

function requiredPort(port, name) {
  if (typeof port !== 'function') throw new TypeError(`${name} port is required.`);
  return port;
}

export function createImageCaptionApplication({ getProfile, sendCompletion } = {}) {
  const readProfile = requiredPort(getProfile, 'Profile');
  const send = requiredPort(sendCompletion, 'Completion');
  return Object.freeze({
    async caption({ media, prompt = '' } = {}) {
      const image = validateWorkspaceMedia(media, 'image');
      const profile = await readProfile();
      if (!profile || profile.protocol !== 'openai-chat-completions'
          || !Array.isArray(profile.input_media_types) || !profile.input_media_types.includes('image')
          || typeof profile.model_id !== 'string' || !modelIdPattern.test(profile.model_id)) {
        throw new TypeError('The active model profile does not support image input.');
      }
      const base = profileUrl(profile);
      const path = profile.generate_path ?? '/v1/chat/completions';
      if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')
          || path.split('/').includes('..') || /[\r\n\0]/u.test(path)) throw new TypeError('Model endpoint path is invalid.');
      const completion = await send({ ...profile, api_server: base.origin, generate_path: path },
        createImageCaptionRequest({ modelId: profile.model_id, media: image, prompt }));
      const text = completion?.choices?.[0]?.message?.content;
      if (completion.choices[0].finish_reason !== 'stop' || typeof text !== 'string'
          || !text.trim() || text.length > 8000 || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7f]/u.test(text)) {
        throw new TypeError('Image caption response is empty, incomplete, or invalid.');
      }
      return Object.freeze({ image_path: image.path, caption: text.trim(), model_id: profile.model_id });
    },
  });
}

export function createAudioTranscriptionApplication({ getProfile, transcribe } = {}) {
  const readProfile = requiredPort(getProfile, 'Profile');
  const send = requiredPort(transcribe, 'Transcription');
  return Object.freeze({
    async transcribe({ media, language = 'auto' } = {}) {
      const audio = validateWorkspaceMedia(media, 'audio');
      if (typeof language !== 'string' || !languagePattern.test(language)) throw new TypeError('Transcription language is invalid.');
      const profile = await readProfile();
      if (!profile || profile.protocol !== 'koboldcpp') throw new TypeError('Audio transcription requires a KoboldCpp profile.');
      const base = profileUrl(profile);
      const response = await send({ ...profile, api_server: base.origin }, audio, { language });
      const text = response?.text;
      if (typeof text !== 'string' || !text.trim() || text.length > 65_536
          || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7f]/u.test(text)) throw new TypeError('Transcription response is empty or invalid.');
      return Object.freeze({ audio_path: audio.path, transcript: text.trim(), language });
    },
  });
}
