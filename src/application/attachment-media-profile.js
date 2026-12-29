export function selectAttachmentMediaProfile(settings, kind) {
  if (!['image', 'audio'].includes(kind)) throw new TypeError('メディアの種類が不正です。');
  const profiles = Array.isArray(settings?.connection_profiles) ? settings.connection_profiles : [];
  const supports = (profile) => kind === 'image'
    ? profile?.protocol === 'openai-chat-completions' && profile.input_media_types?.includes('image')
    : profile?.protocol === 'koboldcpp';
  return profiles.find((profile) => profile.id === settings.active_connection_profile_id && supports(profile))
    ?? profiles.find(supports);
}
import { createImageCaptionApplication, createAudioTranscriptionApplication } from './media-tools-application.js';


export function createAttachmentMediaProcessingApplication({ getSettings, sendCompletion, transcribe } = {}) {
  if (typeof getSettings !== 'function') throw new TypeError('モデル設定の取得が必要です。');
  return Object.freeze({
    async process({ kind, media } = {}) {
      const profile = selectAttachmentMediaProfile(await getSettings(), kind);
      if (!profile) throw new TypeError('対応するメディア処理プロファイルがありません。');
      const getProfile = () => profile;
      if (kind === 'image') {
        const application = createImageCaptionApplication({ getProfile, sendCompletion });
        return { text: (await application.caption({ media })).caption };
      }
      const application = createAudioTranscriptionApplication({ getProfile, transcribe });
      return { text: (await application.transcribe({ media })).transcript };
    },
  });
}
