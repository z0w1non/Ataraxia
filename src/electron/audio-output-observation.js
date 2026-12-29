// PCM の観測値を利用者の表示言語に合わせる。
export function formatAudioOutputObservation(value, format) {
  if (!value) return '';
  const percent = n => (n * 100).toFixed(2);
  const fields = [value.format, value.rate, value.channels, value.durationMs, percent(value.peak), value.clippedSamples];
  let text = format('gui_audio_output_observation', ...fields);
  if (value.seamStep !== null) text += ' / ' + format('gui_audio_output_seam', percent(value.seamStep));
  return text;
}
