export function createChromiumNarrationAdapter({ synthesis = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance } = {}) {
  if (!synthesis || typeof synthesis.speak !== 'function' || typeof synthesis.cancel !== 'function' || typeof Utterance !== 'function') {
    throw new Error('この環境では読み上げを利用できません。');
  }
  return Object.freeze({
    speak(text) {
      if (typeof text !== 'string' || !text.trim()) throw new TypeError('読み上げる文章がありません。');
      synthesis.cancel();
      synthesis.speak(new Utterance(text));
    },
    stop() { synthesis.cancel(); }
  });
}
