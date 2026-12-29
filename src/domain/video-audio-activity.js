// 音量の変化を観測する。音声が発話か音楽かは判定しない。
export function inspectSubtitleAudioActivity(streams, packets, pcm) {
  const unavailable = () => ({ status: 'indeterminate', evidence: '字幕区間の音声活動は確認できません。' });
  const audios = streams.filter(stream => stream.codec_type === 'audio');
  if (audios.length > 1) return unavailable();
  const [audio] = audios;
  const subtitles = new Map(streams.filter(stream => stream.codec_type === 'subtitle').map(stream => [stream.index, stream]));
  if (!audio || !subtitles.size) return { status: 'not_present', evidence: '音声または字幕がありません。' };
  const number = value => value == null || value === '' ? NaN : Number(value);
  const start = number(audio.start_time), duration = number(audio.duration);
  if (!Number.isFinite(start) || !Number.isFinite(duration) || duration <= 0 || duration > 120
      || !Array.isArray(packets) || !(pcm instanceof Uint8Array) || !pcm.length || pcm.length % 2
      || pcm.length > 8000 * 2 * 121) return unavailable();
  const sampleRate = 8000, windowSamples = 160, sampleCount = pcm.length / 2;
  if (Math.abs(sampleCount / sampleRate - duration) > 0.5) return unavailable();
  const samples = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const windows = [];
  for (let offset = 0; offset < sampleCount; offset += windowSamples) {
    const end = Math.min(sampleCount, offset + windowSamples);
    let energy = 0;
    for (let i = offset; i < end; i++) energy += (samples.getInt16(i * 2, true) / 32768) ** 2;
    if (Math.sqrt(energy / (end - offset)) >= 0.005) windows.push([start + offset / sampleRate, start + end / sampleRate]);
  }
  let count = 0, overlapping = 0;
  for (const packet of packets) {
    const stream = subtitles.get(packet?.stream_index);
    if (!stream) return unavailable();
    const size = number(packet.size);
    if (stream.codec_name === 'mov_text' && Number.isSafeInteger(size) && size >= 0 && size <= 2) continue;
    const from = number(packet.pts_time), length = number(packet.duration_time);
    if (!Number.isFinite(from) || !Number.isFinite(length) || length <= 0) return unavailable();
    count++;
    if (windows.some(([a, b]) => a < from + length && b > from)) overlapping++;
  }
  if (!count) return unavailable();
  return { status: 'observed', count, overlapping,
    evidence: '字幕 ' + count + ' 区間中 ' + overlapping + ' 区間で音量のある音声を観測しました。発話内容との一致は未判定です。' };
}

// 認識区間と字幕の文字列が区間境界で対応するときだけ時刻を比較する。
export function inspectSubtitleSpeechTiming(cues, segments, audio) {
  const unknown = () => ({ status: 'indeterminate', evidence: '字幕と発話の区間対応は確認できません。' });
  const normalize = text => typeof text === 'string'
    ? text.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu, '') : '';
  const number = value => typeof value === 'number' ? value
    : typeof value === 'string' && /^-?\d+(?:\.\d+)?$/u.test(value) ? Number(value) : NaN;
  const offset = number(audio?.start_time), duration = number(audio?.duration);
  if (!Number.isFinite(offset) || offset < 0 || !Number.isFinite(duration) || duration <= 0 || duration > 120
      || !Array.isArray(cues) || !cues.length || cues.length > 100
      || !Array.isArray(segments) || !segments.length || segments.length > 1000) return unknown();
  const valid = [];
  let previousEnd = 0;
  for (const segment of segments) {
    const start = number(segment?.start), end = number(segment?.end), text = normalize(segment?.text);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < previousEnd - 0.001
        || end <= start || end > duration + 0.25 || !text) return unknown();
    valid.push({ start: offset + start, end: offset + end, text });
    previousEnd = end;
  }
  let index = 0, mismatches = 0, maxDifference = 0;
  for (const cue of cues) {
    const expected = normalize(cue?.text);
    if (!expected || !Number.isFinite(cue.start) || !Number.isFinite(cue.end) || cue.end <= cue.start) return unknown();
    let text = '', start = valid[index]?.start, end;
    while (index < valid.length && text.length < expected.length) {
      const segment = valid[index++];
      text += segment.text;
      end = segment.end;
    }
    if (text !== expected || end === undefined) return unknown();
    const difference = Math.max(Math.abs(cue.start - start), Math.abs(cue.end - end));
    maxDifference = Math.max(maxDifference, difference);
    if (difference > 0.5) mismatches++;
  }
  if (index !== valid.length) return unknown();
  return { status: mismatches ? 'improve' : 'pass', count: cues.length, mismatches,
    evidence: '字幕と認識区間の最大時刻差は ' + maxDifference.toFixed(2) + ' 秒です。許容差は 0.5 秒です。' };
}
