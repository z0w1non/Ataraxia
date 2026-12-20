const defaultVoicesTimeoutMs = 2000;

export function createChromiumNarrationAdapter({ synthesis = globalThis.speechSynthesis,
  Utterance = globalThis.SpeechSynthesisUtterance, voicesTimeoutMs = defaultVoicesTimeoutMs,
  onStateChange = () => {} } = {}) {
  if (!synthesis || typeof synthesis.speak !== 'function' || typeof synthesis.cancel !== 'function' || typeof Utterance !== 'function') {
    throw new Error('この環境では読み上げを利用できません。');
  }
  if (!Number.isSafeInteger(voicesTimeoutMs) || voicesTimeoutMs < 1 || voicesTimeoutMs > 5000) {
    throw new RangeError('音声一覧の待機時間は1〜5,000 msにしてください。');
  }
  let generation = 0;
  let cancelVoiceWait;
  let state = 'idle';
  const setState = (next) => { if (state !== next) { state = next; onStateChange(next); } };

  function getVoices() {
    try {
      const voices = synthesis.getVoices?.();
      return Array.isArray(voices) ? voices : [];
    } catch { return []; }
  }

  function waitForVoices() {
    if (typeof synthesis.addEventListener !== 'function' || typeof synthesis.removeEventListener !== 'function') {
      return Promise.reject(new Error('この環境では音声を利用できません。'));
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      let timer;
      const finish = (available, error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        synthesis.removeEventListener('voiceschanged', onVoicesChanged);
        cancelVoiceWait = undefined;
        if (error) reject(error);
        else resolve(available);
      };
      const onVoicesChanged = () => { if (getVoices().length > 0) finish(true); };
      timer = setTimeout(() => finish(false, new Error('この環境では音声を利用できません。')), voicesTimeoutMs);
      cancelVoiceWait = () => finish(false);
      try { synthesis.addEventListener('voiceschanged', onVoicesChanged); }
      catch { finish(false, new Error('この環境では音声を利用できません。')); return; }
      onVoicesChanged();
    });
  }

  return Object.freeze({
    async speak(text) {
      if (typeof text !== 'string' || !text.trim()) throw new TypeError('読み上げる文章がありません。');
      const requestGeneration = ++generation;
      setState('starting');
      cancelVoiceWait?.();
      synthesis.cancel();
      try {
        if (typeof synthesis.getVoices === 'function' && getVoices().length === 0) {
          const voicesAvailable = await waitForVoices();
          if (!voicesAvailable || requestGeneration !== generation) return false;
        }
        if (requestGeneration !== generation) return false;
        const utterance = new Utterance(text);
        const finish = () => { if (requestGeneration === generation) setState('idle'); };
        utterance.onend = finish;
        utterance.onerror = finish;
        setState('speaking');
        synthesis.speak(utterance);
        return true;
      } catch (error) {
        if (requestGeneration === generation) setState('idle');
        throw error;
      }
    },
    stop() {
      generation += 1;
      cancelVoiceWait?.();
      synthesis.cancel();
      setState('idle');
    },
  });
}
