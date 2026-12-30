import { defaultMediaExportSettings, mediaExportFormats, validateMediaExportSettings } from '../domain/media-export-settings.js';

export function connectMediaExport({ document, api, selected, status, format, isBusy }) {
  const find = name => document.querySelector('#media-export-' + name);
  const fields = Object.fromEntries(['format', 'quality', 'width', 'height', 'fps', 'rate', 'channels', 'bitrate', 'depth', 'run'].map(key => [key, find(key)]));
  const rows = Object.fromEntries(['quality', 'size', 'fps', 'rate', 'channels', 'bitrate', 'depth'].map(key => [key, find(key + '-row')]));
  if (!api || !Object.values(fields).every(Boolean) || !Object.values(rows).every(Boolean)) return { update() {}, dispose() {} };
  let kind = null, running = false;
  const saved = new Map();
  const options = (element, values, value) => {
    element.replaceChildren(...values.map(item => {
      const option = document.createElement('option'); option.value = String(item); option.textContent = String(item); return option;
    }));
    element.value = String(value);
  };
  const read = () => ({ format: fields.format.value, quality: Number(fields.quality.value),
    width: Number(fields.width.value), height: Number(fields.height.value), fps: Number(fields.fps.value),
    sampleRate: Number(fields.rate.value), channels: Number(fields.channels.value),
    bitrate: Number(fields.bitrate.value), bitDepth: Number(fields.depth.value) });
  function update() {
    const entry = selected(), next = entry ? (entry.type === 'music' ? 'audio' : entry.type) : null;
    if (next !== kind) {
      if (kind) saved.set(kind, read());
      kind = next;
      if (kind) {
        const s = saved.get(kind) ?? defaultMediaExportSettings(kind);
        options(fields.format, mediaExportFormats[kind], s.format);
        fields.quality.value = String(s.quality); fields.width.value = String(s.width); fields.height.value = String(s.height);
        options(fields.fps, [24, 25, 30, 50, 60], s.fps); options(fields.rate, [22050, 24000, 44100, 48000], s.sampleRate);
        options(fields.channels, [1, 2], s.channels); options(fields.bitrate, [64, 96, 128, 192, 256, 320], s.bitrate);
        options(fields.depth, [16, 24], s.bitDepth);
      }
    }
    const image = kind === 'image', video = kind === 'video', audio = kind === 'audio', f = fields.format.value;
    rows.quality.hidden = !(image || video || (audio && f === 'flac'));
    rows.size.hidden = !(image || video); rows.fps.hidden = !video;
    rows.rate.hidden = rows.channels.hidden = !(audio || video);
    rows.bitrate.hidden = !(video || (audio && f === 'mp3')); rows.depth.hidden = !(audio && f === 'wav');
    for (const field of Object.values(fields)) field.disabled = !kind || running || isBusy();
    let valid = false;
    if (kind) { try { validateMediaExportSettings(kind, read()); valid = true; } catch { /* 入力途中は実行しない。 */ } }
    fields.run.disabled = !valid || running || isBusy();
  }
  const onChange = () => update();
  const onRun = async () => {
    const entry = selected();
    if (!entry || running || isBusy()) return;
    try {
      const settings = validateMediaExportSettings(kind, read());
      running = true; update();
      const records = await api.list();
      const ref = records.find(item => item.id === entry.id && item.kind === (entry.type === 'music' ? 'audio' : entry.type));
      if (!ref) throw new Error('Missing export source.');
      const name = await api.export({ source: ref, settings });
      status.textContent = name ? format('gui_media_export_saved') + ' / ' + name : format('gui_speech_cancelled');
    } catch { status.textContent = format('gui_media_export_failed'); }
    finally { running = false; update(); }
  };
  const controls = Object.entries(fields).filter(([key]) => key !== 'run').map(([, field]) => field);
  for (const field of controls) { field.addEventListener('change', onChange); field.addEventListener('input', onChange); }
  fields.run.addEventListener('click', onRun);
  update();
  return { update, dispose() {
    for (const field of controls) { field.removeEventListener('change', onChange); field.removeEventListener('input', onChange); }
    fields.run.removeEventListener('click', onRun);
  } };
}
