// This function is serialized into the renderer for both smoke presentations.
export function inspectGuiTargetView() {
  const visibility = new WeakMap();
  const rectangles = new WeakMap();
  const rendered = (element) => {
    if (!visibility.has(element)) {
      const style = element.getClientRects().length ? getComputedStyle(element) : null;
      visibility.set(element, Boolean(style && style.visibility !== 'hidden' && style.display !== 'none'));
    }
    return visibility.get(element);
  };
  const rect = (element) => {
    if (!rectangles.has(element)) {
      const { width, height } = element.getBoundingClientRect();
      rectangles.set(element, { width, height });
    }
    return rectangles.get(element);
  };
  const min = 44;
  const small = (target) => target.width < min - 0.5 || target.height < min - 0.5;
  const candidates = [...document.querySelectorAll('summary, button[aria-expanded], [role="button"][aria-expanded]')];
  const disclosures = candidates.filter(rendered).map(rect);
  const buttons = [...document.querySelectorAll('button')].filter(rendered).map((element) => ({
    id: element.id || null, className: element.className, label: element.textContent.trim().slice(0, 80),
    parent: element.parentElement?.className, ...rect(element),
  }));
  const checkboxes = [...document.querySelectorAll('input[type="checkbox"], input[type="radio"]')]
    .filter(rendered).map((element) => ({ id: element.id || null, type: element.type,
      label: Boolean(element.labels?.length), ...rect(element.labels?.[0] ?? element) }));
  const forms = [...document.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), select, textarea')]
    .filter(rendered).map((element) => ({ id: element.id || null, tag: element.tagName.toLowerCase(),
      type: element.type || null, ...rect(element) }));
  const smallest = (targets, key) => targets.length ? Math.min(...targets.map((target) => target[key])) : 0;
  return {
    disclosures: { minimumHeight: min, candidateCount: candidates.length, count: disclosures.length,
      unavailableCount: candidates.length - disclosures.length,
      undersizedCount: disclosures.filter(({ height }) => height < min - 0.5).length,
      smallestHeight: smallest(disclosures, 'height') },
    buttons: { minimumHeight: min, count: buttons.length,
      undersizedWidthCount: buttons.filter(({ width }) => width < min - 0.5).length,
      undersizedCount: buttons.filter(({ height }) => height < min - 0.5).length,
      undersizedTargets: buttons.filter(small),
      smallestWidth: smallest(buttons, 'width'), smallestHeight: smallest(buttons, 'height') },
    checkboxes: { minimumWidth: min, minimumHeight: min, count: checkboxes.length,
      missingLabelCount: checkboxes.filter((target) => !target.label && !target.id).length,
      undersizedCount: checkboxes.filter(small).length, undersizedTargets: checkboxes.filter(small),
      smallestWidth: smallest(checkboxes, 'width'), smallestHeight: smallest(checkboxes, 'height'), targets: checkboxes },
    forms: { minimumWidth: min, minimumHeight: min, count: forms.length, undersizedCount: forms.filter(small).length,
      undersizedTargets: forms.filter(small), smallestWidth: smallest(forms, 'width'),
      smallestHeight: smallest(forms, 'height'), targets: forms },
  };
}

export function assessGuiTargetAudit(audit) {
  return ['mainView', 'settingsView'].every((name) => {
    const view = audit?.[name];
    return ['disclosures', 'buttons', 'checkboxes', 'forms'].every((group) =>
      Number.isInteger(view?.[group]?.count) && view[group].count >= (
        (group === 'disclosures' && name === 'settingsView') || (group === 'checkboxes' && name === 'mainView') ? 0 : 1)
      && view[group].undersizedCount === 0
      && (view[group].count === 0 || (Number.isFinite(view[group].smallestHeight) && view[group].smallestHeight >= 43.5
        && (group === 'disclosures' || (Number.isFinite(view[group].smallestWidth) && view[group].smallestWidth >= 43.5)))))
      && view.buttons.undersizedWidthCount === 0 && view.checkboxes.missingLabelCount === 0;
  });
}
