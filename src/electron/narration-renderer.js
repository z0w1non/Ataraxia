export function createChromiumNarrationAdapter({ synthesis = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance } = {}) {
  if (!synthesis || typeof synthesis.speak !== 'function' || typeof synthesis.cancel !== 'function' || typeof Utterance !== 'function') {
    throw new Error('この環境では読み上げを利用できません。');
  }
  return Object.freeze({
    speak(text) {
      if (typeof text !== 'string' || !text.trim()) throw new TypeError('読み上げる文章がありません。');
      if (typeof synthesis.getVoices === 'function') {
        let voices;
        try { voices = synthesis.getVoices(); } catch { voices = null; }
        if (!Array.isArray(voices) || voices.length === 0) throw new Error('この環境では音声を利用できません。');
      }
      synthesis.cancel();
      synthesis.speak(new Utterance(text));
    },
    stop() { synthesis.cancel(); }
  });
}
