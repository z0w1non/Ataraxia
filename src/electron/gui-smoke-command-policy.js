export async function inspectCommandPolicy(waitForDom) {
  const waitFor = async (predicate, description) => {
    if (!await waitForDom(predicate, { timeoutMs: 8000 })) {
      throw new Error('Command policy did not reach: ' + description);
    }
  };
  const panel = document.querySelector('#settings-panel');
  if (panel.hidden) document.querySelector('#settings-view-toggle').click();
  document.querySelector('#settings-tab-command-policy').click();
  const details = document.querySelector('#command-policy-details');
  const input = document.querySelector('#command-policy-json');
  const save = document.querySelector('#command-policy-save');
  const status = document.querySelector('#command-policy-status');
  await waitFor(() => input.value, 'load');
  const ruleGroup = document.querySelector('#command-policy-rules fieldset');
  const referenceGroup = document.querySelector('fieldset.settings-group.ui-group');
  if (!ruleGroup || !referenceGroup) throw new Error('Group frame is missing.');
  const ruleStyle = getComputedStyle(ruleGroup), referenceStyle = getComputedStyle(referenceGroup);
  if (ruleStyle.borderTopLeftRadius === '0px' || ruleStyle.borderTopLeftRadius !== referenceStyle.borderTopLeftRadius
      || ruleStyle.borderTopStyle !== referenceStyle.borderTopStyle
      || ruleStyle.borderTopWidth !== referenceStyle.borderTopWidth) {
    throw new Error('Command policy group frames must use the shared rounded style.');
  }
  if (!details.open) details.querySelector(':scope > summary')?.click();
  const header = document.querySelector('.command-policy-header');
  const fields = [...ruleGroup.querySelectorAll('input')];
  const fieldTops = fields.map(field => field.getBoundingClientRect().top);
  if (!header || header.hidden || fields.length !== 4 || Math.max(...fieldTops) - Math.min(...fieldTops) > 2
      || fields.some(field => !field.getAttribute('aria-label'))) {
    throw new Error('Command policy fields must be labeled and aligned in one row.');
  }
  const original = JSON.parse(input.value);
  const candidate = structuredClone(original);
  const rule = candidate.find((item) => item.id === 'git_status');
  if (!rule || !Number.isInteger(rule.timeout_seconds) || rule.timeout_seconds >= 3600) {
    throw new Error('Synthetic command policy rule is missing or cannot be changed.');
  }
  rule.timeout_seconds += 1;
  const write = (value) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    save.click();
  };
  const ruleIndex = original.findIndex(item => item.id === 'git_status');
  const timeout = document.querySelector('#command-policy-rule-' + ruleIndex + '-timeout_seconds');
  if (!timeout) throw new Error('Command policy timeout field is missing.');
  const read = () => window.ataraxia.commands.getPolicy();
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  let changed = false;
  let invalidRejected = false;
  let restored = false;
  try {
    const initialStatus = status.textContent;
    timeout.value = String(rule.timeout_seconds);
    timeout.dispatchEvent(new Event('input', { bubbles: true }));
    save.click();
    await waitFor(() => save.disabled && status.textContent !== initialStatus, 'save');
    changed = equal(await read(), candidate);
    const previousStatus = status.textContent;
    write('{invalid');
    await waitFor(() => !save.disabled && status.textContent !== previousStatus && Boolean(status.textContent), 'invalid JSON rejection');
    invalidRejected = equal(await read(), candidate);
  } finally {
    const previousStatus = status.textContent;
    write(JSON.stringify(original, null, 2));
    if (!await waitForDom(() => save.disabled && status.textContent !== previousStatus, { timeoutMs: 8000 })) {
      throw new Error('Command policy restore did not complete. ' + JSON.stringify({ disabled: save.disabled,
        statusChanged: status.textContent !== previousStatus, inputRestored: input.value === JSON.stringify(original, null, 2),
        storedRestored: equal(await read(), original) }));
    }
    restored = equal(await read(), original);
  }
  return { loaded: true, saved: changed, invalidRejected, restored, ruleCount: original.length,
    passed: changed && invalidRejected && restored };
}
