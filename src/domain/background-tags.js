export function validateBackgroundTags(value) {
  if (!Array.isArray(value) || value.length > 12) throw new TypeError('Invalid background tags.');
  const tags = value.map(tag => {
    if (typeof tag !== 'string' || !tag.trim() || tag.trim().length > 32 || /[\u0000-\u001f\u007f,、]/u.test(tag)) {
      throw new TypeError('Invalid background tag.');
    }
    return tag.trim();
  });
  if (new Set(tags.map(tag => tag.toLocaleLowerCase('und'))).size !== tags.length) throw new TypeError('Duplicate background tags.');
  return tags;
}

export function chooseTaggedBackground(images, tags, answer, current) {
  if (typeof answer !== 'string' || !answer.trim()) return current;
  const text = answer.normalize('NFKC').toLocaleLowerCase('und');
  let best = current, score = 0;
  for (const image of images) {
    const matches = (tags[image.id] ?? []).filter(tag => text.includes(tag.normalize('NFKC').toLocaleLowerCase('und'))).length;
    if (matches > score || (matches === score && matches > 0 && image.id === current)) { best = image.id; score = matches; }
  }
  return best;
}

export function lastConfirmedBackgroundAnswer(entries) {
  if (!Array.isArray(entries)) return null;
  const request = entries.findLast(entry => entry?.kind === 'user_query');
  if (!request || request.turn_status !== 'completed') return null;
  const answer = entries.findLast(entry => entry?.kind === 'assistant_report' && entry.parent_entry_id === request.entry_id);
  const candidate = request.response_candidates?.find(item => item.id === request.active_candidate_id);
  const text = candidate?.response_text ?? answer?.body;
  if (!answer || typeof text !== 'string' || !text.trim()) return null;
  return { key: String(request.entry_id) + ':' + String(request.active_candidate_id ?? answer.entry_id), text: text.slice(0, 1_048_576) };
}
