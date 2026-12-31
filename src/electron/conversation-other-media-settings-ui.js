// 参照素材や本文を読み取らず、生成・編集の共通設定を取得する。
export function readOtherConversationMediaSettings(document) {
  const byId = id => document.getElementById(id);
  const value = id => byId(id)?.value;
  const number = id => {
    const field = byId(id);
    return field && field.value !== '' && field.validity?.valid !== false && Number.isFinite(Number(field.value)) ? Number(field.value) : undefined;
  };
  const checked = id => byId(id)?.checked;
  const compact = object => Object.fromEntries(Object.entries(object).filter(([, entry]) => entry !== undefined));
  const result = {};
  if (byId('music-duration')) result.music = { music: compact({ duration: number('music-duration'), bpm: number('music-bpm'),
    key: number('music-key'), mode: value('music-mode'), style: value('music-style'), seed: number('music-seed'),
    volume: number('music-volume'), loop: checked('music-loop') }), part: value('music-part') };
  if (byId('speech-backend')) {
    const field = key => document.querySelector?.('#speech-generation-rows [data-speech-field="' + key + '"]')
      ?? document.querySelector?.('#speech-generation-row [data-speech-field="' + key + '"]');
    const numeric = key => { const input = field(key); return input && input.value !== '' && input.validity?.valid !== false ? Number(input.value) : undefined; };
    const backend = value('speech-backend');
    const processing = {};
    for (const key of ['trimSilence', 'noiseGate', 'normalize']) {
      const input = document.querySelector?.('[data-speech-processing="' + key + '"]');
      if (input) processing[key] = input.checked;
    }
    const sampling = compact(Object.fromEntries(['speed', 'pitch', 'intonation', 'volume'].map(key => [key, numeric(key)])));
    if (backend === 'windows') { sampling.pitch = 0; sampling.intonation = 1; }
    result.speech = { segment: compact({ backend, speaker: numeric('speaker'), pauseMs: numeric('pause'),
      settings: sampling }), processing };
  }
  if (byId('sound-effect-kind')) result.effect = compact({ kind: value('sound-effect-kind'), durationMs: number('sound-effect-duration'),
    volume: number('sound-effect-volume'), seed: number('sound-effect-seed'), loop: checked('sound-effect-loop') });
  if (byId('video-edit-speed')) result['video-edit'] = compact({ speed: number('video-edit-speed'),
    scale: checked('video-edit-use-scale') ? compact({ width: number('video-edit-scale-width'), height: number('video-edit-scale-height') }) : undefined,
    fps: checked('video-edit-use-fps') ? number('video-edit-fps') : undefined });
  if (byId('media-composition-plan')) {
    let plan;
    try { plan = JSON.parse(value('media-composition-plan')); } catch { /* 編集途中のJSONは継承しない。 */ }
    const dimensions = [[640, 360], [1280, 720], [1920, 1080]].some(([w, h]) => plan?.width === w && plan?.height === h);
    result.composition = compact({ width: dimensions ? plan.width : undefined, height: dimensions ? plan.height : undefined,
      sceneDuration: number('media-composition-duration'), audioGain: number('media-composition-gain') });
  }
  if (byId('audio-mix-normalize')) {
    const gain = document.querySelector?.('#audio-mix-rows [data-mix-field="gain"]');
    const parsed = gain?.value !== '' && gain?.value !== undefined ? Number(gain.value) : 1;
    result['audio-mix'] = compact({ normalize: checked('audio-mix-normalize'), gain: Number.isFinite(parsed) ? parsed : undefined });
  }
  return result;
}
