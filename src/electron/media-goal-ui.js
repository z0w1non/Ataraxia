export function connectMediaGoalEditor({ document, api, format }) {
  const controls = {
    'plan': document.querySelector('#image-goal-plan'),
    'status': document.querySelector('#image-goal-status'),
    'load': document.querySelector('#image-goal-load'),
    'template': document.querySelector('#image-goal-template'),
    'save': document.querySelector('#image-goal-save'),
    'check': document.querySelector('#image-goal-check'),
    'dispatch': document.querySelector('#image-goal-dispatch'),
  };
  const editor = controls.plan, status = controls.status, load = controls.load, template = controls.template;
  const save = controls.save, check = controls.check, dispatch = controls.dispatch;
  if (!editor || !status || !load || !template || !save || !check || !dispatch
      || !['goalRead', 'goalSave', 'goalReconcile', 'goalDispatch', 'jobs'].every(key => typeof api[key] === 'function')) return () => {};
  let revision = null, savedPlan = null, busy = false, disposed = false;
  const update = () => {
    for (const element of [editor, load, template, check]) element.disabled = busy;
    save.disabled = busy || revision === null;
    dispatch.disabled = busy || revision === null || !savedPlan;
  };
  const readPlan = () => JSON.parse(editor.value);
  const perform = action => async () => {
    if (busy) return;
    busy = true; update();
    try { await action(); } catch { if (!disposed) status.textContent = format('gui_image_goal_failed'); }
    finally { busy = false; if (!disposed) update(); }
  };
  const onLoad = perform(async () => {
    const state = await api.goalRead();
    revision = state?.revision ?? 0;
    savedPlan = state?.plan ?? null;
    editor.value = JSON.stringify(state?.plan ?? { mode: 'paused', maxJobs: 0, items: [] }, null, 2);
    refreshStructuredJsonForm(editor);
    status.textContent = format('gui_image_goal_loaded');
  });
  const onTemplate = perform(async () => {
    const state = await api.goalRead(), jobs = (await api.jobs()).filter(job => job.request && !job.request.operation).slice(0, 1000);
    revision = state?.revision ?? 0;
    savedPlan = null;
    editor.value = JSON.stringify({ mode: 'paused', maxJobs: jobs.length, items: jobs.map(job => ({
      id: job.id, kind: 'image', request: job.request, dependsOn: [], jobId: job.id
    })) }, null, 2);
    refreshStructuredJsonForm(editor);
    status.textContent = format('gui_image_goal_loaded');
  });
  const onSave = perform(async () => {
    const state = await api.goalSave({ revision, plan: readPlan() });
    revision = state.revision; savedPlan = state.plan; editor.value = JSON.stringify(savedPlan, null, 2);
    refreshStructuredJsonForm(editor);
    status.textContent = format('gui_image_goal_saved');
  });
  const onCheck = perform(async () => {
    const result = await api.goalReconcile(readPlan());
    status.textContent = result.entries.map(item => item.id + ' / ' + format('gui_image_goal_' + item.status)).join('\n')
      + '\n' + format('gui_image_goal_budget') + ' ' + result.remainingBudget;
  });
  const onDispatch = perform(async () => {
    if (JSON.stringify(readPlan()) !== JSON.stringify(savedPlan)) throw new Error('Save the plan first.');
    const result = await api.goalReconcile(savedPlan);
    if (!result.ready.length) { status.textContent = format('gui_image_goal_none'); return; }
    const dispatched = await api.goalDispatch({ revision, itemId: result.ready[0] });
    if (dispatched.cancelled) { status.textContent = format('gui_generated_image_cancelled'); return; }
    revision = dispatched.result.state.revision; savedPlan = dispatched.result.state.plan;
    editor.value = JSON.stringify(savedPlan, null, 2);
    refreshStructuredJsonForm(editor);
    status.textContent = format('gui_generated_image_queued');
  });
  for (const [element, handler] of [[load, onLoad], [template, onTemplate], [save, onSave], [check, onCheck], [dispatch, onDispatch]]) {
    element.addEventListener('click', handler);
  }
  update();
  return () => {
    disposed = true;
    for (const [element, handler] of [[load, onLoad], [template, onTemplate], [save, onSave], [check, onCheck], [dispatch, onDispatch]]) {
      element.removeEventListener('click', handler);
    }
  };
}
import { refreshStructuredJsonForm } from './structured-json-form.js';

