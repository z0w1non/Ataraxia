const str = label => ({ type: 'string', label });
const num = (label, min, max, integer = false) => ({ type: integer ? 'integer' : 'number', label, min, max });
const choice = (label, values) => ({ type: 'string', label, enum: values });
const list = (label, item) => ({ type: 'array', label, item });
const group = (label, fields) => ({ type: 'object', label, fields });
const optional = spec => ({ ...spec, optional: true });
const ref = group('素材', { kind: choice('種類', ['image', 'video', 'audio', 'subtitles']),
  id: str('素材 ID'), sha256: str('SHA-256') });
const scene = group('場面', { source: { ...ref, nullable: true }, start: num('素材の開始秒', 0, 120),
  duration: { ...num('長さ（秒）', 0.04, 120), default: 3 }, description: optional(str('場面の説明')),
  narration: optional(group('ナレーション', { text: str('文章'), speaker: num('話者 ID', 0, 2147483647, true),
    backend: choice('音声エンジン', ['voicevox', 'windows']), settings: optional({ type: 'object' }) })) });
const imageRequest = group('生成条件', { modelId: str('モデル ID'), prompt: { ...str('説明'), multiline: true },
  width: { ...num('幅', 1, 8192, true), default: 512 }, height: { ...num('高さ', 1, 8192, true), default: 512 },
  steps: { ...num('ステップ数', 1, 200, true), default: 20 }, cfg: { ...num('CFG', 0, 30), default: 7 },
  seed: num('シード', 0, 4294967295, true), negativePrompt: optional(str('除外する内容')),
  edit: optional({ type: 'object', label: '編集条件' }) });
const music = group('音楽条件', { prompt: { ...str('説明'), multiline: true }, duration: { ...num('長さ（秒）', 4, 60), default: 12 },
  bpm: { ...num('テンポ', 60, 180, true), default: 100 }, key: { ...num('主音（MIDI）', 48, 72, true), default: 60 },
  mode: choice('調性', ['major', 'minor']), style: choice('音色', ['ambient', 'acoustic', 'electronic']),
  seed: num('シード', 0, 4294967295, true), volume: { ...num('音量', 0, 0.8), default: 0.4 }, loop: { type: 'boolean', label: 'ループ' } });
const effect = group('効果音条件', { kind: choice('種類', ['tone', 'sweep', 'noise']),
  durationMs: { ...num('長さ（ms）', 100, 30000, true), default: 500 },
  volume: { ...num('音量', 0, 0.8), default: 0.4 }, seed: num('シード', 0, 4294967295, true), loop: { type: 'boolean', label: 'ループ' } });
const speech = list('音声区間', group('区間', { text: { ...str('文章'), multiline: true },
  speaker: num('話者 ID', 0, 2147483647, true), pauseMs: num('間隔（ms）', 0, 5000, true),
  backend: optional(choice('音声エンジン', ['voicevox', 'windows'])), settings: optional({ type: 'object', label: '音声調整' }) }));
const audioRequest = group('生成条件', value => ({
  type: choice('音声の種類', ['music', 'effect', 'speech']),
  settings: value.type === 'effect' ? effect : value.type === 'speech' ? speech : music,
  originSession: optional({ type: 'object', label: '生成元セッション' })
}));
const item = group('生成項目', value => ({ id: str('項目 ID'), kind: choice('種類', ['image', 'audio', 'video', 'subtitles']),
  dependsOn: list('先行項目 ID', str('項目 ID')), referenceFrom: optional(str('参照元の項目 ID')),
  jobId: optional(str('ジョブ ID')), request: { ...(value.kind === 'image' ? imageRequest
    : value.kind === 'audio' ? audioRequest : { type: 'object', label: '生成条件' }), resettable: true } }));
const dimensions = { width: { ...num('幅', 1, 1920, true), default: 1280 },
  height: { ...num('高さ', 1, 1080, true), default: 720 } };
export const mediaInputSchemas = {
  'image-goal-plan': group(null, { mode: choice('実行状態', ['paused', 'active', 'stopped']),
    maxJobs: num('実行上限', 0, 1000, true), items: list('生成項目', item) }),
  'mixed-goal-plan': group(null, { mode: choice('実行状態', ['paused', 'active', 'stopped']),
    maxJobs: num('実行上限', 0, 1000, true), items: list('生成項目', item) }),
  'media-composition-storyboard': group(null, { ...dimensions, scenes: list('場面', scene),
    music: optional(music), effect: optional(group('効果音', { source: ref, start: num('配置時刻（秒）', 0, 120),
      gain: { ...num('音量', 0, 2), default: 1 } })) }),
  'media-composition-plan': group(null, { ...dimensions, scenes: list('場面', group('場面', { source: ref,
    start: num('素材の開始秒', 0, 120), duration: { ...num('長さ（秒）', 0.04, 120), default: 3 } })),
    audio: list('音声', group('音声', { source: ref, start: num('配置時刻（秒）', 0, 120),
      gain: { ...num('音量', 0, 2), default: 1 } })), subtitles: optional({ type: 'array', label: '字幕' }) }),
  'music-score': list(null, group('音符', { key: { ...num('音高（MIDI）', 36, 84, true), nullable: true },
    frame_length: { ...num('フレーム長', 1, 4096, true), default: 15 }, lyric: str('かな') })),
  'remote-media-payload': { type: 'object' }
};
