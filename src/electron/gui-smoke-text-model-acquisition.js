export async function inspectTextModelAcquisition(waitForDom) {
  const fail = reason => ({ passed: false, failedChecks: ['text-model-' + reason] });
  document.querySelector('[data-settings-subpage-button="models"]')?.click();
  const find = id => document.querySelector('#text-model-' + id);
  const purpose = find('purpose'), family = find('family'), capacity = find('capacity');
  const distribution = find('distribution'), catalog = find('catalog'), install = find('install');
  if (!purpose || !family || !capacity || !distribution || !catalog || !find('gpu')?.disabled
      || !find('gpu-fit')?.disabled || !install?.checkVisibility()) return fail('controls');
  const fields = [distribution, family, capacity, catalog].map(control => control.closest('.ui-field'));
  if (fields.some(field => !field || !field.parentElement?.classList.contains('ui-stack'))) return fail('stack');
  const spaced = fields.every((field, index) => {
    const label = field.querySelector('label')?.getBoundingClientRect();
    const control = [distribution, family, capacity, catalog][index].getBoundingClientRect();
    const aligned = label && (control.top > label.bottom
      || (control.left >= label.right - 1 && control.top < label.bottom && control.bottom > label.top));
    return aligned
      && (index === 0 || field.getBoundingClientRect().top > fields[index - 1].getBoundingClientRect().bottom);
  });
  if (!spaced) return fail('spacing');
  const original = [purpose.value, family.value, capacity.value, distribution.value];
  const change = (control, value) => {
    control.value = value;
    control.dispatchEvent(new Event('change', { bubbles: true }));
  };
  try {
    if (!await waitForDom(() => catalog.options.length > 0 && family.options.length > 1, { timeoutMs: 8000 })) return fail('step-1');
    find('recommend').click();
    const recommended = await waitForDom(() => Boolean(find('resources').textContent && find('estimate').textContent), { timeoutMs: 8000 });
    if (!recommended || find('details').textContent || find('resources').textContent.length > 200
        || find('estimate').textContent.length > 120) return fail('step-2');
    change(purpose, 'work');
    change(family, 'Qwen');
    change(capacity, '8');
    change(distribution, 'official-upstream');
    if (!catalog.options.length || !install.disabled) return fail('step-3');
    find('catalog-preview').click();
    const previewed = await waitForDom(() => !install.disabled && find('details').textContent.includes('SHA-256'), { timeoutMs: 8000 });
    change(capacity, '4');
    return { passed: Boolean(previewed && install.disabled && find('cancel').disabled) };
  } finally {
    [purpose, family, capacity, distribution].forEach((control, index) => change(control, original[index]));
  }
}
