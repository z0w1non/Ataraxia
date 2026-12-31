import { refreshStructuredJsonForm } from './structured-json-form.js';
import { connectAdditionalLoras } from './additional-loras-ui.js';

export function connectAgentMedia({ document, api, format, listModels, getOriginSession = () => null }) {
  const find = id => document.querySelector('#agent-media-' + id);
  const [instruction, proposal, propose, run, cancel, status] = ['instruction', 'proposal', 'propose', 'run', 'cancel', 'status'].map(find);
  if (![instruction, proposal, propose, run, cancel, status].every(Boolean)
      || !['propose', 'run', 'cancel'].every(key => typeof api?.[key] === 'function')) return () => {};
  let busy = false, disposed = false;
  const lora = find('lora'), strength = find('lora-strength');
  let priorFields, appliedFields;
  const loraList = connectAdditionalLoras({ document, primary: lora, strength, add: find('lora-add'),
    container: find('lora-list'), format, onChange: applyToProposal });
  function applyLora(request) {
    const selected = loraList?.read() ?? (lora?.value ? [{ id: lora.value, strength: Number(strength?.value) }] : []);
    if (!selected.length) return request;
    if (!['image', 'video'].includes(request?.type) || selected.some(item => !Number.isFinite(item.strength)
        || item.strength < -2 || item.strength > 2)) throw new TypeError('Invalid LoRA selection.');
    const { loras: _loras, ...settings } = request.settings;
    return { ...request, settings: { ...settings, loras: selected } };
  }
  function updateLora() {
    if (lora) lora.disabled = busy;
    if (strength) strength.disabled = busy || !lora?.value;
  }
  function applyToProposal() {
    updateLora();
    if (!proposal.value.trim()) return;
    try {
      const request = JSON.parse(proposal.value);
      if (!['image', 'video'].includes(request.type)) return;
      {
        const fields = value => value.loras !== undefined ? { loras: value.loras } : {};
        if (appliedFields && JSON.stringify(fields(request.settings)) === JSON.stringify(appliedFields)) {
          delete request.settings.loras; Object.assign(request.settings, priorFields);
        }
        priorFields = fields(request.settings);
        const updated = applyLora(request);
        appliedFields = updated !== request ? fields(updated.settings) : undefined;
        proposal.value = JSON.stringify(updated, null, 2); refreshStructuredJsonForm(proposal);
        return;
      }
    } catch { /* 編集中の JSON は生成時に検証する。 */ }
  }
  if (lora && strength && typeof listModels === 'function') {
    void Promise.resolve().then(listModels).then(models => {
      if (disposed) return;
      const loras = models.filter(item => item.capabilities?.some(capability => ['image-lora', 'video-lora'].includes(capability)));
      loraList?.setModels(loras);
      for (const model of loras) {
        const option = document.createElement('option');
        option.value = model.id; option.textContent = [model.label ?? model.id, model.version].filter(Boolean).join(' / ');
        lora.append(option);
      }
    }).catch(() => { if (!disposed) status.textContent = format('gui_agent_media_lora_failed'); });
    if (!loraList) {
      lora.addEventListener('change', applyToProposal);
      strength.addEventListener('input', applyToProposal);
    }
  }
  function update() {
    instruction.disabled = proposal.disabled = propose.disabled = busy;
    run.disabled = busy || !proposal.value.trim();
    cancel.disabled = !busy;
    updateLora();
    loraList?.setBusy(busy);
  }
  const perform = action => async () => {
    if (busy) return;
    busy = true; update(); status.textContent = format('gui_agent_media_working');
    try { await action(); }
    catch { if (!disposed) status.textContent = format('gui_agent_media_failed'); }
    finally { busy = false; if (!disposed) update(); }
  };
  const onPropose = perform(async () => {
    const result = await api.propose(instruction.value);
    if (disposed) return;
    if (result) {
      priorFields = result.settings?.loras ? { loras: result.settings.loras } : {};
      const updated = applyLora(result);
      appliedFields = updated !== result ? { loras: updated.settings.loras } : undefined;
      proposal.value = JSON.stringify(updated, null, 2); refreshStructuredJsonForm(proposal);
    }
    status.textContent = format(result ? 'gui_agent_media_ready' : 'gui_agent_media_cancelled');
  });
  const onRun = perform(async () => {
    const request = applyLora(JSON.parse(proposal.value));
    proposal.value = JSON.stringify(request, null, 2); refreshStructuredJsonForm(proposal);
    const result = await api.run(request, getOriginSession());
    if (!disposed) status.textContent = result ? format('gui_agent_media_saved') + ' ' + result.id
      : format('gui_agent_media_cancelled');
  });
  const onCancel = () => { void api.cancel(); };
  propose.addEventListener('click', onPropose); run.addEventListener('click', onRun);
  cancel.addEventListener('click', onCancel); proposal.addEventListener('input', update);
  update();
  return () => {
    disposed = true; if (busy) onCancel();
    propose.removeEventListener('click', onPropose); run.removeEventListener('click', onRun);
    cancel.removeEventListener('click', onCancel); proposal.removeEventListener('input', update);
    lora?.removeEventListener('change', applyToProposal); strength?.removeEventListener('input', applyToProposal);
    loraList?.dispose();
  };
}
