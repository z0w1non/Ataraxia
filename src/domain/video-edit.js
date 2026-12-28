const finite = value => typeof value === 'number' && Number.isFinite(value);

export function parseVideoRanges(text) {
  if (typeof text !== 'string' || text.length > 2000) throw new TypeError('Invalid video ranges.');
  return validateVideoRanges(text.trim().split(/\r?\n/u).map(line => {
    const match = /^\s*(\d+(?:\.\d{1,3})?)\s*-\s*(\d+(?:\.\d{1,3})?)\s*$/u.exec(line);
    if (!match) throw new TypeError('Invalid video range.');
    return { start: Number(match[1]), end: Number(match[2]) };
  }));
}

function validateVideoRanges(ranges, duration = Infinity) {
  if (!Array.isArray(ranges) || ranges.length < 1 || ranges.length > 16) throw new TypeError('Invalid video ranges.');
  return ranges.map(range => {
    if (!range || typeof range !== 'object' || Array.isArray(range) || Object.keys(range).some(key => !['start', 'end'].includes(key))
        || !finite(range.start) || !finite(range.end) || range.start < 0 || range.end <= range.start || range.end > duration
        || range.end > 86400 || [range.start, range.end].some(value => Math.abs(value * 1000 - Math.round(value * 1000)) > 0.000001)) {
      throw new RangeError('Invalid video range.');
    }
    return Object.freeze({ start: range.start, end: range.end });
  });
}

// 字幕時刻は編集後の動画を基準にする。
export function validateVideoSubtitles(cues, duration = Infinity) {
  if (!Array.isArray(cues) || cues.length > 100) throw new TypeError('Invalid video subtitles.');
  let previousEnd = 0, length = 0;
  return cues.map(cue => {
    if (!cue || typeof cue !== 'object' || Array.isArray(cue) || Object.keys(cue).some(key => !['start', 'end', 'text'].includes(key))
        || !finite(cue.start) || !finite(cue.end) || cue.start < previousEnd || cue.end <= cue.start || cue.end > duration + 0.001
        || cue.end > 86400 || Math.abs(cue.start * 1000 - Math.round(cue.start * 1000)) > 0.000001
        || Math.abs(cue.end * 1000 - Math.round(cue.end * 1000)) > 0.000001
        || typeof cue.text !== 'string' || !cue.text.trim() || cue.text.length > 200
        || /[\x00-\x09\x0b-\x1f\x7f<>]|\n\s*\n/u.test(cue.text)) throw new RangeError('Invalid video subtitle cue.');
    length += cue.text.length;
    if (length > 10000) throw new RangeError('Video subtitles are too long.');
    previousEnd = cue.end;
    return Object.freeze({ start: cue.start, end: cue.end, text: cue.text.trim() });
  });
}

export function parseVideoSubtitles(text) {
  if (typeof text !== 'string' || text.length > 16000) throw new TypeError('Invalid subtitle text.');
  const normalized = text.replace(/\r\n?/gu, '\n').trim();
  if (!normalized) return [];
  const seconds = value => {
    const match = /^(\d{2}):([0-5]\d):([0-5]\d),(\d{3})$/u.exec(value);
    if (!match) throw new TypeError('Invalid subtitle timestamp.');
    return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4]) / 1000;
  };
  return validateVideoSubtitles(normalized.split(/\n\s*\n/gu).map(block => {
    const lines = block.split('\n');
    if (!/^\d+$/u.test(lines.shift() ?? '')) throw new TypeError('Invalid subtitle index.');
    const times = (lines.shift() ?? '').split(/\s+-->\s+/u);
    if (times.length !== 2) throw new TypeError('Invalid subtitle timing.');
    return { start: seconds(times[0]), end: seconds(times[1]), text: lines.join('\n') };
  }));
}

export function formatVideoSubtitles(cues) {
  const timestamp = value => {
    const ms = Math.round(value * 1000);
    const pad = (n, size = 2) => String(n).padStart(size, '0');
    return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
  };
  return validateVideoSubtitles(cues).map((cue, index) => `${index + 1}\n${timestamp(cue.start)} --> ${timestamp(cue.end)}\n${cue.text}`).join('\n\n');
}

// 原稿の各行を文字数に応じて配分する。音声認識による同期時刻ではない。
export function generateVideoSubtitles(text, duration) {
  if (typeof text !== 'string' || text.length > 16000 || !finite(duration) || duration <= 0 || duration > 86400) {
    throw new TypeError('Invalid subtitle script or duration.');
  }
  const lines = text.replace(/\r\n?/gu, '\n').split('\n').map(line => line.trim()).filter(Boolean);
  const milliseconds = Math.round(duration * 1000);
  if (!lines.length || lines.length > 100 || milliseconds < lines.length) throw new RangeError('Invalid subtitle script length.');
  const weights = lines.map(line => [...line].length);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let elapsed = 0, weight = 0;
  const cues = lines.map((line, index) => {
    weight += weights[index];
    const end = Math.max(elapsed + 1, Math.min(milliseconds - (lines.length - index - 1), Math.round(milliseconds * weight / total)));
    const cue = { start: elapsed / 1000, end: end / 1000, text: line };
    elapsed = end;
    return cue;
  });
  return validateVideoSubtitles(cues, milliseconds / 1000);
}

// 保存記録から表示と条件再利用に必要な値だけを取り出す。
export function describeVideoRecord({ edit, streams } = {}) {
  const timing = {};
  if (edit && typeof edit === 'object') {
    for (const key of ['start', 'end', 'speed']) if (finite(edit[key]) && edit[key] >= 0) timing[key] = edit[key];
    if (edit.crop && ['x', 'y', 'width', 'height'].every(key => Number.isSafeInteger(edit.crop[key]) && edit.crop[key] >= 0)) {
      timing.crop = Object.fromEntries(['x', 'y', 'width', 'height'].map(key => [key, edit.crop[key]]));
    }
    if (edit.subtitles) {
      try { timing.subtitles = validateVideoSubtitles(edit.subtitles); } catch { /* 無効な字幕は表示しない。 */ }
    }
    if (edit.ranges) {
      try { timing.ranges = validateVideoRanges(edit.ranges); } catch { /* 無効な範囲は表示しない。 */ }
    }
    if (Number.isSafeInteger(edit.fps) && [24, 25, 30, 50, 60].includes(edit.fps)) timing.fps = edit.fps;
    if (edit.scale && ['width', 'height'].every(key => Number.isSafeInteger(edit.scale[key]) && edit.scale[key] >= 2 && edit.scale[key] <= 3840)) {
      timing.scale = { width: edit.scale.width, height: edit.scale.height };
    }
  }
  const tracks = (Array.isArray(streams) ? streams : []).slice(0, 16).flatMap(stream => {
    if (!stream || !['video', 'audio'].includes(stream.codec_type)) return [];
    const result = { codec_type: stream.codec_type };
    if (typeof stream.codec_name === 'string' && /^[a-z0-9_]{1,40}$/iu.test(stream.codec_name)) result.codec_name = stream.codec_name;
    for (const key of ['width', 'height', 'channels']) if (Number.isSafeInteger(stream[key]) && stream[key] > 0) result[key] = stream[key];
    const duration = Number(stream.duration);
    if (Number.isFinite(duration) && duration > 0) result.duration = duration;
    return [result];
  });
  return { edit: Object.keys(timing).length ? timing : null, streams: tracks };
}

// 時刻と寸法だけを受け取り、実行引数やフィルター式は受け取らない。
export function validateVideoEdit(edit, source) {
  if (!edit || typeof edit !== 'object' || Array.isArray(edit)
      || Object.keys(edit).some(key => !['start', 'end', 'speed', 'crop', 'subtitles', 'ranges', 'scale', 'fps'].includes(key))
      || !finite(source?.duration) || source.duration <= 0
      || !Number.isSafeInteger(source.width) || source.width < 2
      || !Number.isSafeInteger(source.height) || source.height < 2) throw new TypeError('Invalid video edit source.');
  const { start = 0, end = source.duration, speed = 1, crop = null } = edit;
  if (!finite(start) || !finite(end) || start < 0 || end <= start || end > source.duration
      || !finite(speed) || speed < 0.25 || speed > 4) throw new RangeError('Invalid video edit timing.');
  if (crop !== null && (!crop || typeof crop !== 'object' || Array.isArray(crop)
      || Object.keys(crop).some(key => !['x', 'y', 'width', 'height'].includes(key))
      || ![crop.x, crop.y, crop.width, crop.height].every(value => Number.isSafeInteger(value) && value >= 0 && value % 2 === 0)
      || crop.width < 2 || crop.height < 2 || crop.x + crop.width > source.width || crop.y + crop.height > source.height)) {
    throw new RangeError('Invalid video crop.');
  }
  if (edit.ranges !== undefined && (edit.start !== undefined || edit.end !== undefined)) throw new TypeError('Conflicting video ranges.');
  const ranges = edit.ranges === undefined ? null : validateVideoRanges(edit.ranges, source.duration);
  const duration = (ranges ? ranges.reduce((total, range) => total + range.end - range.start, 0) : end - start) / speed;
  const scale = edit.scale;
  if (scale !== undefined && (!scale || typeof scale !== 'object' || Array.isArray(scale)
      || Object.keys(scale).some(key => !['width', 'height'].includes(key))
      || ![scale.width, scale.height].every(value => Number.isSafeInteger(value) && value >= 2 && value <= 3840 && value % 2 === 0)
      || scale.width * scale.height > 3840 * 2160)) throw new RangeError('Invalid video scale.');
  const width = scale?.width ?? crop?.width ?? source.width, height = scale?.height ?? crop?.height ?? source.height;
  if (edit.fps !== undefined && (![24, 25, 30, 50, 60].includes(edit.fps) || !finite(source.fps) || source.fps <= 0
      || edit.fps <= source.fps * speed || duration > 120 || width > 1920 || height > 1080)) {
    throw new RangeError('Invalid video interpolation.');
  }
  const subtitles = edit.subtitles === undefined ? null : validateVideoSubtitles(edit.subtitles, duration);
  return Object.freeze({ start, end, speed, crop: crop && Object.freeze({ ...crop }), ...(ranges ? { ranges } : {}), ...(subtitles ? { subtitles } : {}),
    ...(scale ? { scale: Object.freeze({ ...scale }) } : {}), ...(edit.fps !== undefined ? { fps: edit.fps } : {}), duration, width, height });
}
