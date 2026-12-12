const expectedWhisperWords = new Set(['turn', 'left', 'next', 'street']);

export function containsExpectedWhisperPhrase(transcript) {
  if (typeof transcript !== 'string' || transcript.trim().length === 0) return false;
  const words = new Set(transcript.match(/[A-Za-z]+/gu)?.map((word) => word.toLowerCase()) ?? []);
  return [...expectedWhisperWords].every((word) => words.has(word));
}
