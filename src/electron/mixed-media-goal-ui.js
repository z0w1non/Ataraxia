export function createMixedGoalExample() {
  const items = [];
  for (let index = 0; index < 30; index++) {
    const group = index < 20 ? 'background' : 'portrait';
    const reference = index > 20 ? { referenceFrom: 'portrait-21', dependsOn: ['portrait-21'] } : { dependsOn: [] };
    items.push({ id: group + '-' + (index + 1), kind: 'image', ...reference, request: {
      modelId: 'sdxl-base-1', prompt: group === 'background' ? 'Illustrated landscape scene ' + (index + 1)
        : 'Character portrait illustration ' + (index - 19), width: 512, height: 512, steps: 20, cfg: 7, seed: index + 1,
      ...(index > 20 ? { edit: { mode: 'reference', denoise: 0.35 } } : {})
    } });
  }
  for (let index = 0; index < 5; index++) items.push({ id: 'music-' + (index + 1), kind: 'audio', dependsOn: [],
    request: { type: 'music', settings: { prompt: 'Instrumental background ' + (index + 1), duration: 12,
      bpm: 90 + index * 10, key: 60, mode: 'major', style: 'ambient', seed: index + 1, volume: 0.4, loop: true } } });
  for (let index = 0; index < 30; index++) items.push({ id: 'effect-' + (index + 1), kind: 'audio', dependsOn: [],
    request: { type: 'effect', settings: { kind: ['tone', 'sweep', 'noise'][index % 3], durationMs: 500 + index * 50,
      volume: 0.4, seed: index + 1, loop: false } } });
  return { mode: 'paused', maxJobs: 65, items };
}

export function connectMixedMediaGoal({ document, api, format, scheduleInterval = setInterval, cancelInterval = clearInterval }) {
  const names = ['plan', 'status', 'load', 'example', 'save', 'check', 'run', 'cancel', 'retry-id', 'retry'];
  const controls = { plan: document.querySelector('#mixed-goal-plan'), status: document.querySelector('#mixed-goal-status'),
    load: document.querySelector('#mixed-goal-load'), example: document.querySelector('#mixed-goal-example'),
    save: document.querySelector('#mixed-goal-save'), check: document.querySelector('#mixed-goal-check'),
    run: document.querySelector('#mixed-goal-run'), cancel: document.querySelector('#mixed-goal-cancel'),
    'retry-id': document.querySelector('#mixed-goal-retry-id'), retry: document.querySelector('#mixed-goal-retry') };
  if (names.some(name => !controls[name]) || !['read', 'save', 'check', 'run', 'retry', 'cancel'].every(k => typeof api?.[k] === 'function')) return () => {};
  let revision = null, busy = false, disposed = false, timer;
  const update = () => {
    for (const name of names.filter(n => !['status', 'cancel'].includes(n))) controls[name].disabled = busy;
    controls.save.disabled = controls.run.disabled = controls.retry.disabled = busy || revision === null;
    controls.cancel.disabled = !busy;
  };
  const show = key => { if (!disposed) controls.status.textContent = format(key); };
  const plan = () => JSON.parse(controls.plan.value);
  function display(state) {
    revision = state?.revision ?? 0;
    controls.plan.value = JSON.stringify(state?.plan ?? { mode: 'paused', maxJobs: 0, items: [] }, null, 2);
    refreshStructuredJsonForm(controls.plan);
  }
  function assessment(result) {
    if (!disposed) controls.status.textContent = result.entries.map(e => e.id + ' / ' + format('gui_image_goal_' + e.status)).join('\n')
      + '\n' + format('gui_image_goal_budget') + ' ' + result.remainingBudget;
  }
  const perform = fn => async () => {
    if (busy) return;
    busy = true; update();
    try { await fn(); } catch { show('gui_image_goal_failed'); }
    finally { if (timer !== null && timer !== undefined) cancelInterval(timer); timer = null; busy = false; if (!disposed) update(); }
  };
  const load = perform(async () => { display(await api.read()); show('gui_image_goal_loaded'); });
  const example = perform(async () => {
    const state = await api.read(); revision = state?.revision ?? 0;
    controls.plan.value = JSON.stringify(createMixedGoalExample(), null, 2);
    refreshStructuredJsonForm(controls.plan); show('gui_image_goal_loaded');
  });
  const save = perform(async () => { display(await api.save({ revision, plan: plan() })); show('gui_image_goal_saved'); });
  const check = perform(async () => assessment(await api.check(plan())));
  const execute = retry => perform(async () => {
    const state = await api.read();
    if (!state || state.revision !== revision || JSON.stringify(state.plan) !== JSON.stringify(plan())) throw new Error('Save first.');
    let monitoring = true, polling = false;
    timer = scheduleInterval(async () => {
      if (!monitoring || polling || disposed) return;
      polling = true;
      try {
        const state = await api.read();
        if (!monitoring || disposed || !state) return;
        const result = await api.check(state.plan);
        if (monitoring && !disposed) assessment(result);
      } catch { /* 次の周期で再試行する。 */ }
      finally { polling = false; }
    }, 2000);
    try {
      const result = retry ? await api.retry({ revision, itemId: controls['retry-id'].value }) : await api.run({ revision });
      if (result === null) show('gui_generated_image_cancelled');
      const latest = await api.read();
      if (disposed) return;
      display(latest);
      if (latest) assessment(await api.check(latest.plan));
    } finally {
      monitoring = false;
      if (timer !== null && timer !== undefined) cancelInterval(timer);
      timer = null;
    }
  });
  const run = execute(false), retry = execute(true), cancel = () => { void api.cancel(); };
  const handlers = [[controls.load, load], [controls.example, example], [controls.save, save], [controls.check, check],
    [controls.run, run], [controls.retry, retry], [controls.cancel, cancel]];
  for (const [el, fn] of handlers) el.addEventListener('click', fn);
  update();
  return () => {
    disposed = true; if (timer !== null && timer !== undefined) cancelInterval(timer); if (busy) cancel();
    for (const [el, fn] of handlers) el.removeEventListener('click', fn);
  };
}
import { refreshStructuredJsonForm } from './structured-json-form.js';

