import { validateMediaComposition } from '../domain/media-composition.js';
import { validateStoryboard } from '../domain/media-storyboard.js';
import { validateMediaCheckpoint, validateMediaOriginSession } from '../domain/media-checkpoint.js';
import { joinSpeechWaves } from '../domain/speech-plan.js';
import { validateVideoSubtitles } from '../domain/video-edit.js';

// 明示された改行を区切りとし、長い行は字幕の文字数制限に合わせて分割する。
function narrationLines(text) {
  return text.split(/\r?\n/u).flatMap(line => {
    const parts = [];
    let rest = line.trim();
    while (rest.length > 200) {
      let limit = 200;
      if (/[\uD800-\uDBFF]/u.test(rest[limit - 1])) limit--;
      const prefix = rest.slice(0, limit);
      const boundary = [...prefix.matchAll(/[。！？!?\s]/gu)].at(-1);
      const cut = boundary && boundary.index >= limit / 2 ? boundary.index + boundary[0].length : limit;
      parts.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trimStart();
    }
    if (rest) parts.push(rest);
    return parts;
  });
}

export function createStoryboardPreparation({ verifySource, speech, music, saveAudio, readAudio } = {}) {
  if (![verifySource, speech, music, saveAudio, readAudio].every(p => typeof p === 'function')) throw new TypeError('Storyboard ports are required.');
  const cached = new Map();
  async function prepareAudio(key, generate, metadata, signal, verifySources) {
    const existing = cached.get(key);
    if (existing) {
      try {
        const record = await readAudio(existing.ref, { signal });
        if (record.sha256 === existing.ref.sha256) return { ref: existing.ref, bytes: record.bytes, cues: existing.cues };
      } catch (error) { signal?.throwIfAborted(); }
      cached.delete(key);
    }
    signal?.throwIfAborted();
    const output = await generate();
    signal?.throwIfAborted();
    await verifySources();
    const bytes = joinSpeechWaves([{ bytes: output.bytes, pauseMs: 0 }]);
    const record = await saveAudio(bytes, metadata, { signal });
    const ref = validateMediaCheckpoint('audio', { kind: 'audio', id: record.id, sha256: record.sha256 });
    if (cached.size >= 128) cached.delete(cached.keys().next().value);
    cached.set(key, { ref, cues: output.cues });
    return { ref, bytes, cues: output.cues };
  }
  return async function prepare(input, { signal, originSession, authorizeOrigin = async () => false } = {}) {
    originSession = validateMediaOriginSession(originSession);
    const script = validateStoryboard(input);
    const linesByScene = script.scenes.map(scene => scene.narration ? narrationLines(scene.narration.text) : []);
    const allLines = linesByScene.flat();
    // 字幕の制約は音声生成前に確認する。
    validateVideoSubtitles(allLines.map((text, index) => ({ start: index, end: index + 1, text })));
    const verifySources = async () => {
      signal?.throwIfAborted();
      if (originSession && !await authorizeOrigin(originSession)) throw new Error('Storyboard origin is not authorized.');
      for (const ref of [...script.scenes.map(scene => scene.source), ...(script.effect ? [script.effect.source] : [])]) {
        signal?.throwIfAborted();
        if (await verifySource(ref, { signal }) !== true) throw new Error('Storyboard source is not authorized.');
      }
    };
    await verifySources();
    const audio = [], subtitles = [];
    for (const [index, scene] of script.scenes.entries()) {
      if (!scene.narration) continue;
      await verifySources();
      const key = JSON.stringify(['speech', originSession ?? null, scene.narration]);
      const result = await prepareAudio(key, async () => {
        const waves = [], cues = [];
        let elapsed = 0;
        for (const line of linesByScene[index]) {
          await verifySources();
          const output = await speech([{ ...scene.narration, text: line }], { signal });
          signal?.throwIfAborted();
          const bytes = joinSpeechWaves([{ bytes: output.bytes, pauseMs: 0 }]);
          const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
          const seconds = view.getUint32(40, true) / (view.getUint32(24, true) * view.getUint16(22, true) * 2);
          const start = Math.round(elapsed * 1000) / 1000;
          elapsed += seconds;
          const end = Math.round(elapsed * 1000) / 1000;
          if (elapsed > scene.duration + 0.001 || end <= start) throw new RangeError('Narration exceeds scene duration or is too short.');
          waves.push({ bytes, pauseMs: 0 });
          cues.push({ start, end, text: line });
        }
        return { bytes: joinSpeechWaves(waves), cues };
      }, {
        kind: 'audio', source: 'speech', label: 'Storyboard narration ' + (index + 1),
        modelId: scene.narration.backend === 'windows' ? 'Windows SAPI' : 'VOICEVOX',
        prompt: linesByScene[index].join(''), ...(originSession ? { originSession } : {}), settings: {
          segments: JSON.stringify(linesByScene[index].map(line => ({ length: line.length, speaker: scene.narration.speaker,
            pauseMs: 0, settings: scene.narration.settings,
            ...(scene.narration.backend ? { backend: scene.narration.backend } : {}) }))),
          processing: JSON.stringify({})
        }
      }, signal, verifySources);
      const view = new DataView(result.bytes.buffer, result.bytes.byteOffset, result.bytes.byteLength);
      const seconds = view.getUint32(40, true) / (view.getUint32(24, true) * view.getUint16(22, true) * 2);
      if (seconds > scene.duration + 0.001) throw new RangeError('Narration exceeds scene duration.');
      audio.push({ source: result.ref, start: scene.at, gain: 1 });
      subtitles.push(...result.cues.map(cue => ({ ...cue,
        start: Math.round((scene.at + cue.start) * 1000) / 1000,
        end: Math.round((scene.at + cue.end) * 1000) / 1000 })));
    }
    if (script.music) {
      await verifySources();
      const key = JSON.stringify(['music', originSession ?? null, script.music]);
      const result = await prepareAudio(key, () => music({ music: script.music }, { signal }), {
        kind: 'music', source: 'music', label: 'Storyboard music', modelId: 'Ataraxia', version: '1',
        prompt: script.music.prompt, ...(originSession ? { originSession } : {}),
        settings: Object.fromEntries(Object.entries(script.music).filter(([key]) => key !== 'prompt'))
      }, signal, verifySources);
      audio.push({ source: result.ref, start: 0, gain: 0.35 });
    }
    if (script.effect) audio.push(script.effect);
    signal?.throwIfAborted();
    await verifySources();
    const plan = { width: script.width, height: script.height,
      scenes: script.scenes.map(({ source, start, duration }) => ({ source, start, duration })), audio, subtitles };
    validateMediaComposition(plan);
    return plan;
  };
}
