export function inspectModelParameterMirror({ restore = true } = {}) {
  const names = ['context_size', 'max_tokens', 'temperature', 'top_p', 'top_k', 'presence_penalty', 'frequency_penalty', 'repetition_penalty', 'seed', 'stop'];
  const fields = names.map((name) => document.querySelector('#model-parameter-' + name));
  const thinking = document.querySelector('#model-thinking-enabled');
  const mirror = document.querySelector('#model-request-parameters');
  const auto = document.querySelector('#model-parameter-seed-auto');
  if (!thinking || !mirror || !auto || fields.some((field) => !field)) throw new Error('Model parameter controls are missing.');
  const original = fields.map((field) => field.value);
  const originalThinking = thinking.checked;
  const originalMirror = JSON.parse(mirror.value);
  const write = (field, value) => {
    field.value = String(value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const values = { context_size: 8192, max_tokens: 768, temperature: 0.83, top_p: 0.85, top_k: 70,
    presence_penalty: 0.2, frequency_penalty: -0.2, repetition_penalty: 1.1, seed: 42, stop: 'SYNTHETIC_STOP_A\nSYNTHETIC_STOP_B' };
  let passed = false;
  let seedAutomaticSelected = false;
  let invalidInputRejected = false;
  let restored = false;
  let restoreMismatch = [];
  try {
    write(fields[2], '');
    invalidInputRejected = JSON.stringify(JSON.parse(mirror.value)) === JSON.stringify(originalMirror);
    write(fields[2], original[2]);
    thinking.checked = false;
    thinking.dispatchEvent(new Event('change', { bubbles: true }));
    for (const name of names.slice(0, 8)) {
      const range = document.querySelector('#model-parameter-' + name + '-range');
      if (!range) throw new Error('Model parameter range is missing: ' + name);
      write(range, values[name]);
    }
    auto.click();
    seedAutomaticSelected = fields[8].value === '-1';
    for (let index = 0; index < names.length; index++) write(fields[index], values[names[index]]);
    const actual = JSON.parse(mirror.value);
    passed = invalidInputRejected && seedAutomaticSelected && names.slice(0, -1).every((name) => actual[name] === values[name])
      && actual.stop?.join('|') === 'SYNTHETIC_STOP_A|SYNTHETIC_STOP_B';
  } finally {
    if (restore) {
      for (let index = 0; index < fields.length; index++) write(fields[index], original[index]);
      thinking.checked = originalThinking;
      thinking.dispatchEvent(new Event('change', { bubbles: true }));
      const currentMirror = JSON.parse(mirror.value);
      restoreMismatch = names.filter((name, index) => fields[index].value !== original[index]
        || JSON.stringify(currentMirror[name]) !== JSON.stringify(originalMirror[name]));
      if (thinking.checked !== originalThinking) restoreMismatch.push('thinking');
      restored = restoreMismatch.length === 0;
    }
  }
  return { passed, seedAutomaticSelected, invalidInputRejected, restored, restoreMismatch };
}
