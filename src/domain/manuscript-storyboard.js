// 空行で場面を区切る。映像の指定がなければ原稿をそのまま素材の説明に使う。
export function draftStoryboardScenes({ text, seconds, speaker, backend = 'voicevox' } = {}) {
  if (typeof text !== 'string' || !text.trim() || text.length > 12000
      || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(text)
      || !Number.isFinite(seconds) || seconds < 0.04 || seconds > 120
      || Math.abs(seconds * 1000 - Math.round(seconds * 1000)) > 0.000001
      || !Number.isSafeInteger(speaker) || speaker < 0 || speaker > 2147483647
      || !['voicevox', 'windows'].includes(backend)) throw new TypeError('Invalid manuscript.');
  const paragraphs = text.trim().split(/\r?\n\s*\r?\n/u).map(part => part.trim()).filter(Boolean);
  if (paragraphs.length > 6) throw new RangeError('Too many scenes.');
  const milliseconds = Math.round(seconds * 1000);
  if (milliseconds < paragraphs.length * 40) throw new RangeError('Scene duration is too short.');
  let previous = 0;
  return paragraphs.map((paragraph, index) => {
    const lines = paragraph.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
    const visual = /^(?:映像|visual)\s*[:：]\s*(.+)$/iu.exec(lines[0]);
    const description = visual ? visual[1].trim() : paragraph;
    const narration = (visual ? lines.slice(1).join('\n') : paragraph).replace(/^(?:ナレーション|narration)\s*[:：]\s*/iu, '').trim();
    if (!description || description.length > 2000 || narration.length > 2000) throw new RangeError('Scene text exceeds limit.');
    const end = Math.round(milliseconds * (index + 1) / paragraphs.length);
    const duration = (end - previous) / 1000; previous = end;
    return { source: null, start: 0, duration, description, ...(narration ? { narration: {
      text: narration, speaker, ...(backend === 'windows' ? { backend } : {})
    } } : {}) };
  });
}
