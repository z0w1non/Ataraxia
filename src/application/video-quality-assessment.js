import { validateMediaCheckpoint } from '../domain/media-checkpoint.js';
import { observeVideoFrameChanges } from '../domain/video-motion-observation.js';
import { inspectSubtitleAudioActivity } from '../domain/video-audio-activity.js';

// ストリームの開始・終了時刻だけを比較し、口唇同期の判定には使わない。
export function inspectVideoStreamTiming(streams) {
  const videos = streams.filter(stream => stream.codec_type === 'video');
  const audios = streams.filter(stream => stream.codec_type === 'audio');
  if (videos.length > 1 || audios.length > 1) {
    return { status: 'indeterminate', evidence: '複数の映像または音声ストリームがあり、対応する時刻を特定できません。' };
  }
  const [video] = videos, [audio] = audios;
  if (!audio) return { status: 'not_present', evidence: '音声ストリームはありません。' };
  const number = value => value === undefined || value === null || value === '' ? NaN : Number(value);
  const vs = number(video?.start_time), as = number(audio.start_time);
  const vd = number(video?.duration), ad = number(audio.duration);
  if (![vs, as, vd, ad].every(Number.isFinite) || vd <= 0 || ad <= 0) {
    return { status: 'indeterminate', evidence: '映像と音声の開始・終了時刻を比較できません。' };
  }
  const startDifference = Math.abs(vs - as), endDifference = Math.abs(vs + vd - as - ad);
  const round = value => Math.round(value * 1000) / 1000;
  return { status: Math.max(startDifference, endDifference) > 0.25 ? 'improve' : 'pass',
    startDifference: round(startDifference), endDifference: round(endDifference),
    evidence: '映像と音声の開始差 ' + round(startDifference) + ' 秒、終了差 ' + round(endDifference) + ' 秒。' };
}

// 字幕ストリームの時刻範囲を確認する。発話内容との同期は別の検証を要する。
export function inspectVideoSubtitleTiming(streams) {
  const video = streams.find(stream => stream.codec_type === 'video');
  const subtitles = streams.filter(stream => stream.codec_type === 'subtitle');
  if (!subtitles.length) return { status: 'not_present', evidence: '字幕ストリームはありません。' };
  const number = value => value == null || value === '' ? NaN : Number(value);
  const start = number(video?.start_time), duration = number(video?.duration);
  if (!Number.isFinite(start) || !Number.isFinite(duration) || duration <= 0) {
    return { status: 'indeterminate', evidence: '字幕と映像の時刻範囲を比較できません。' };
  }
  let unknown = false, outside = false;
  for (const stream of subtitles) {
    const from = number(stream.start_time), length = number(stream.duration);
    if (!Number.isFinite(from) || !Number.isFinite(length) || length <= 0) { unknown = true; continue; }
    if (from < start - 0.25 || from + length > start + duration + 0.25) outside = true;
  }
  if (outside) return { status: 'improve', evidence: '字幕の時刻範囲が映像の範囲を超えています。' };
  if (unknown) return { status: 'indeterminate', evidence: '字幕の時刻範囲を確認できません。' };
  return { status: 'pass', evidence: '字幕ストリームの時刻範囲は映像内です。発話との同期は未判定です。' };
}

// 字幕の個々の表示区間を検査する。発話との意味的な同期は判定しない。
export function inspectVideoSubtitleCues(streams, packets) {
  const subtitles = streams.filter(stream => stream.codec_type === 'subtitle');
  if (!subtitles.length) return { status: 'not_present', evidence: '字幕ストリームはありません。' };
  const video = streams.find(stream => stream.codec_type === 'video');
  const number = value => value == null || value === '' ? NaN : Number(value);
  const start = number(video?.start_time), duration = number(video?.duration);
  const indices = new Map(subtitles.map(stream => [stream.index, stream]));
  if (!Number.isFinite(start) || !Number.isFinite(duration) || duration <= 0 || !Array.isArray(packets)
      || subtitles.some(stream => !Number.isSafeInteger(stream.index)) || indices.size !== subtitles.length) {
    return { status: 'indeterminate', evidence: '字幕の表示区間を確認できません。' };
  }
  const ends = new Map();
  let unknown = false, invalid = false, count = 0;
  for (const packet of packets) {
    const stream = indices.get(packet?.stream_index);
    if (!stream) { unknown = true; continue; }
    const size = number(packet.size);
    // mov_text の空パケットは表示区間を持たない。
    if (stream.codec_name === 'mov_text' && Number.isSafeInteger(size) && size <= 2 && size >= 0) continue;
    const from = number(packet.pts_time), length = number(packet.duration_time);
    if (!Number.isFinite(from) || !Number.isFinite(length) || length <= 0) { unknown = true; continue; }
    if (from < start - 0.25 || from + length > start + duration + 0.25
        || (ends.has(stream.index) && from < ends.get(stream.index) - 0.001)) invalid = true;
    ends.set(stream.index, from + length); count++;
  }
  if (invalid) return { status: 'improve', count, evidence: '字幕の表示区間に映像範囲外または同一ストリーム内の重複があります。' };
  if (unknown || ends.size !== subtitles.length) return { status: 'indeterminate', count, evidence: '一部の字幕表示区間を確認できません。' };
  return { status: 'pass', count, evidence: `字幕 ${count} 区間の範囲と重複を確認しました。発話との同期は未判定です。` };
}

// 動画の抽出時刻は固定し、全フレームや音声の品質を保証したとは扱わない。
export function createVideoQualityAssessment({ readAuthorized, probe, readFrame, readMotionSample, readSubtitlePackets, readAudioActivity, checkVision, evaluateFrame, evaluateSequence, evaluateMotion, assessSubtitleContent } = {}) {
  if (![readAuthorized, probe, readFrame, checkVision, evaluateFrame].every(port => typeof port === 'function')) {
    throw new TypeError('Video quality ports are required.');
  }
  return async function assess({ source, description, compareSubtitles = false, compareMotion = false } = {}, { signal } = {}) {
    const ref = validateMediaCheckpoint('source', source);
    if (ref.kind !== 'video' || typeof compareSubtitles !== 'boolean' || typeof compareMotion !== 'boolean' || typeof description !== 'string' || !description.trim() || description.length > 2000
        || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(description)) throw new TypeError('Invalid video quality request.');
    signal?.throwIfAborted();
    const input = await readAuthorized(ref, { signal });
    if (input?.sha256 !== ref.sha256 || typeof input.path !== 'string') throw new Error('Video integrity failed.');
    const recheck = async () => {
      signal?.throwIfAborted();
      const current = await readAuthorized(ref, { signal });
      if (current?.sha256 !== ref.sha256 || current.path !== input.path) throw new Error('Video integrity failed.');
    };
    const metadata = await probe(input.path, { signal });
    await recheck();
    const videos = metadata?.streams?.filter(stream => stream.codec_type === 'video') ?? [];
    if (videos.length > 1) {
      return { status: 'indeterminate', frames: [], evidence: '複数の映像ストリームがあり、評価対象を特定できません。' };
    }
    const [video] = videos;
    const duration = Number(video?.duration ?? metadata?.format?.duration);
    if (!Number.isFinite(duration) || duration <= 0 || duration > 86400 || !Number.isSafeInteger(video?.width)
        || !Number.isSafeInteger(video?.height) || video.width < 2 || video.height < 2) {
      return { status: 'failed', frames: [], evidence: '映像ストリームまたは時間を確認できません。' };
    }
    await checkVision();
    await recheck();
    const timing = inspectVideoStreamTiming(metadata.streams);
    const subtitles = inspectVideoSubtitleTiming(metadata.streams);
    let packets = null;
    let cues = inspectVideoSubtitleCues(metadata.streams, packets);
    if (cues.status === 'indeterminate' && typeof readSubtitlePackets === 'function') {
      try {
        packets = await readSubtitlePackets(input.path, { signal });
        cues = inspectVideoSubtitleCues(metadata.streams, packets);
      }
      catch { signal?.throwIfAborted(); }
      await recheck();
    }
    let audioActivity = inspectSubtitleAudioActivity(metadata.streams, packets, null);
    const audioDuration = Number(metadata.streams.find(stream => stream.codec_type === 'audio')?.duration);
    if (cues.status === 'pass' && typeof readAudioActivity === 'function'
        && Number.isFinite(audioDuration) && audioDuration > 0 && audioDuration <= 120) {
      try { audioActivity = inspectSubtitleAudioActivity(metadata.streams, packets, await readAudioActivity(input.path, { signal })); }
      catch { signal?.throwIfAborted(); }
      await recheck();
    }
    const frames = [], samples = [], images = [];
    for (const fraction of [0.1, 0.5, 0.9]) {
      signal?.throwIfAborted();
      const seconds = duration * fraction;
      const bytes = await readFrame(input.path, seconds, { signal });
      if (typeof evaluateSequence === 'function') images.push(bytes);
      await recheck();
      if (typeof readMotionSample === 'function') {
        try { samples.push(await readMotionSample(input.path, seconds, { signal })); }
        catch { signal?.throwIfAborted(); samples.push(null); }
        await recheck();
      }
      const evaluation = await evaluateFrame(bytes, { prompt: description }, { signal, verify: recheck });
      await recheck();
      if (!evaluation || !['pass', 'improve', 'indeterminate'].includes(evaluation.outcome)
          || typeof evaluation.evidence !== 'string' || !evaluation.evidence.trim() || evaluation.evidence.length > 2000) {
        frames.push({ seconds, outcome: 'indeterminate', evidence: 'フレーム評価を確認できません。' });
      } else frames.push({ seconds, outcome: evaluation.outcome, evidence: evaluation.evidence });
    }
    let sequence = { outcome: 'indeterminate', evidence: '複数時点の意味評価は未確認です。' };
    if (typeof evaluateSequence === 'function') {
      await recheck();
      const result = await evaluateSequence(images, { prompt: description }, { signal, verify: recheck });
      await recheck();
      if (result && ['pass', 'improve', 'indeterminate'].includes(result.outcome)
          && typeof result.evidence === 'string' && result.evidence.trim() && result.evidence.length <= 2000) {
        sequence = { outcome: result.outcome, evidence: result.evidence };
      }
    }
    let motionAssessment = null;
    if (compareMotion) {
      motionAssessment = { outcome: 'indeterminate', evidence: '中央付近の動きは判定できません。' };
      if (duration >= 0.3 && typeof evaluateMotion === 'function') {
        const middle = duration / 2, interval = Math.min(0.12, duration / 4);
        const times = [middle - interval, middle, middle + interval], samples = [];
        for (const seconds of times) {
          signal?.throwIfAborted();
          try { samples.push(await readFrame(input.path, seconds, { signal })); }
          catch { signal?.throwIfAborted(); break; }
          await recheck();
        }
        if (samples.length === 3) {
          await recheck();
          const result = await evaluateMotion(samples, { prompt: description }, { signal, verify: recheck });
          await recheck();
          if (result && ['pass', 'improve', 'indeterminate'].includes(result.outcome)
              && typeof result.evidence === 'string' && result.evidence.trim() && result.evidence.length <= 2000) {
            motionAssessment = { outcome: result.outcome, evidence: result.evidence, times };
          }
        }
      }
    }
    // 時刻の一致だけでは発話内容や口の動きとの同期を確認できない。
    const lipSync = timing.status === 'not_present' ? 'not_present' : 'indeterminate';
    let subtitleContent = null;
    if (compareSubtitles) {
      subtitleContent = typeof assessSubtitleContent === 'function'
        ? await assessSubtitleContent({ path: input.path, streams: metadata.streams }, { signal, verify: recheck })
        : { outcome: 'indeterminate', evidence: '字幕と発話の内容は確認できません。' };
      await recheck();
    }
    const subtitleSync = subtitles.status === 'not_present' ? 'not_present'
      : ['pass', 'improve'].includes(subtitleContent?.sync?.status) ? subtitleContent.sync.status : 'indeterminate';
    const status = timing.status === 'improve' || subtitles.status === 'improve' || cues.status === 'improve' || sequence.outcome === 'improve'
      || subtitleContent?.outcome === 'improve' || subtitleSync === 'improve' || motionAssessment?.outcome === 'improve'
      || frames.some(frame => frame.outcome === 'improve') ? 'improve'
      : timing.status === 'indeterminate' || cues.status === 'indeterminate'
        || lipSync === 'indeterminate' || subtitleSync === 'indeterminate' || subtitleContent?.outcome === 'indeterminate' || motionAssessment?.outcome === 'indeterminate' || sequence.outcome === 'indeterminate'
        || frames.some(frame => frame.outcome === 'indeterminate') ? 'indeterminate' : 'pass';
    const motion = observeVideoFrameChanges(samples);
    const changeEvidence = motion.status === 'observed' ? ' 輝度変化率は ' + motion.differences.join('、') + ' です。' : ' 輝度変化は未確認です。';
    return { status, frames, sequence, timing, subtitles, cues, audioActivity, motion, motionAssessment, lipSync, subtitleSync, subtitleContent,
      evidence: '映像の3時点を評価しました。' + sequence.evidence + timing.evidence + subtitles.evidence + cues.evidence + audioActivity.evidence + changeEvidence
        + (motionAssessment ? ' 中央付近の動き ' + motionAssessment.outcome + '。' + motionAssessment.evidence : '')
        + (subtitleContent?.evidence ?? '') + ' 区間外の連続した動きと口唇同期は判定できません。' };
  };
}
