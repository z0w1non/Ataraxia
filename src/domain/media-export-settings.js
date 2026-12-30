// 書き出し形式と許可する値を媒体ごとに限定する。
export const mediaExportFormats = Object.freeze({
  image: Object.freeze(['png', 'jpeg', 'webp']),
  video: Object.freeze(['mp4', 'webm']),
  audio: Object.freeze(['wav', 'mp3', 'flac']),
  music: Object.freeze(['wav', 'mp3', 'flac'])
});

export function defaultMediaExportSettings(kind) {
  if (!Object.hasOwn(mediaExportFormats, kind)) throw new TypeError('Invalid export kind.');
  const format = mediaExportFormats[kind][0];
  return { format, quality: 85, width: 0, height: 0, fps: 25, sampleRate: 48000, channels: 2, bitrate: 192, bitDepth: 16 };
}

export function validateMediaExportSettings(kind, value) {
  if (!Object.hasOwn(mediaExportFormats, kind) || !value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some(key => !Object.hasOwn(defaultMediaExportSettings(kind), key))) {
    throw new TypeError('Invalid export settings.');
  }
  const settings = { ...defaultMediaExportSettings(kind), ...value };
  const { format, quality, width, height, fps, sampleRate, channels, bitrate, bitDepth } = settings;
  if (!mediaExportFormats[kind].includes(format) || !Number.isInteger(quality) || quality < 1 || quality > 100
      || ![width, height].every(n => Number.isInteger(n) && (n === 0 || (n >= 64 && n <= 4096 && n % 2 === 0)))
      || Boolean(width) !== Boolean(height) || ![24, 25, 30, 50, 60].includes(fps)
      || ![22050, 24000, 44100, 48000].includes(sampleRate) || ![1, 2].includes(channels)
      || ![64, 96, 128, 192, 256, 320].includes(bitrate) || ![16, 24].includes(bitDepth)) {
    throw new RangeError('Invalid export settings.');
  }
  return settings;
}

export function mediaExportArguments(kind, value) {
  const s = validateMediaExportSettings(kind, value);
  const size = s.width ? ['-vf', 'scale=' + s.width + ':' + s.height] : [];
  const audio = ['-ar', String(s.sampleRate), '-ac', String(s.channels)];
  if (kind === 'image') {
    const codec = s.format === 'png' ? ['-c:v', 'png', '-compression_level', String(Math.round(s.quality * 9 / 100))]
      : s.format === 'jpeg' ? ['-c:v', 'mjpeg', '-q:v', String(Math.max(2, Math.round(31 - s.quality * 29 / 100)))]
        : ['-c:v', 'libwebp', '-quality', String(s.quality)];
    return ['-an', ...size, '-frames:v', '1', ...codec];
  }
  if (kind === 'audio' || kind === 'music') {
    const codec = s.format === 'wav' ? ['-c:a', 'pcm_s' + s.bitDepth + 'le']
      : s.format === 'mp3' ? ['-c:a', 'libmp3lame', '-b:a', s.bitrate + 'k']
        : ['-c:a', 'flac', '-compression_level', String(Math.round(s.quality * 12 / 100))];
    return ['-vn', ...audio, ...codec];
  }
  const codec = s.format === 'mp4'
    ? ['-c:v', 'libx264', '-crf', String(Math.round(51 * (100 - s.quality) / 100)), '-c:a', 'aac', '-movflags', '+faststart']
    : ['-c:v', 'libvpx-vp9', '-crf', String(Math.round(63 * (100 - s.quality) / 100)), '-b:v', '0', '-c:a', 'libopus'];
  return [...size, '-r', String(s.fps), '-pix_fmt', 'yuv420p', ...codec, ...audio, '-b:a', s.bitrate + 'k'];
}
