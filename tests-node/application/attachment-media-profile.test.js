import test from 'node:test';
import assert from 'node:assert/strict';
import { selectAttachmentMediaProfile, createAttachmentMediaProcessingApplication } from '../../src/application/attachment-media-profile.js';

test('直接入力できないメディアには対応するローカル処理プロファイルを選ぶ', () => {
  const settings = { active_connection_profile_id: 'text', connection_profiles: [
    { id: 'text', protocol: 'openai-chat-completions', input_media_types: [] },
    { id: 'vision', protocol: 'openai-chat-completions', input_media_types: ['image'] },
    { id: 'speech', protocol: 'koboldcpp', input_media_types: [] },
  ] };
  assert.equal(selectAttachmentMediaProfile(settings, 'image')?.id, 'vision');
  assert.equal(selectAttachmentMediaProfile(settings, 'audio')?.id, 'speech');
  assert.equal(selectAttachmentMediaProfile({ ...settings, active_connection_profile_id: 'vision' }, 'image')?.id, 'vision');
  assert.equal(selectAttachmentMediaProfile({ ...settings, connection_profiles: [] }, 'image'), undefined);
  assert.throws(() => selectAttachmentMediaProfile(settings, 'video'), TypeError);
});

test('画像説明と音声文字起こしを対応プロファイルへ配送し、未設定時は実行しない', async () => {
  const settings = { active_connection_profile_id: 'text', connection_profiles: [
    { id: 'text', protocol: 'openai-chat-completions', input_media_types: [] },
    { id: 'vision', protocol: 'openai-chat-completions', input_media_types: ['image'], model_id: 'vision', host: '127.0.0.1', port: 5001 },
    { id: 'speech', protocol: 'koboldcpp', host: '127.0.0.1', port: 5002 },
  ] };
  const calls = [];
  const application = createAttachmentMediaProcessingApplication({
    getSettings: () => settings,
    sendCompletion: async (profile) => { calls.push(profile.port); return { choices: [{ finish_reason: 'stop', message: { content: '説明' } }] }; },
    transcribe: async (profile) => { calls.push(profile.port); return { text: '音声' }; },
  });
  const image = Buffer.from('89504e470d0a1a0a00000000', 'hex');
  const audio = Buffer.from('RIFF0000WAVEfmt ', 'ascii');
  const media = (path, mime_type, bytes) => ({ path, mime_type, byte_length: bytes.length, data_base64: bytes.toString('base64') });
  assert.deepEqual(await application.process({ kind: 'image', media: media('a.png', 'image/png', image) }), { text: '説明' });
  assert.deepEqual(await application.process({ kind: 'audio', media: media('a.wav', 'audio/wav', audio) }), { text: '音声' });
  settings.connection_profiles = [];
  await assert.rejects(application.process({ kind: 'image' }));
  assert.deepEqual(calls, [5001, 5002]);
});
