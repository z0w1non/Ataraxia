export function connectProjectAccordion(trigger, panel, initiallyExpanded = true) {
  let expanded = Boolean(initiallyExpanded);
  const setExpanded = (value) => {
    expanded = Boolean(value);
    trigger.setAttribute('aria-expanded', String(expanded));
    panel.hidden = !expanded;
  };
  trigger.addEventListener('click', () => setExpanded(!expanded));
  setExpanded(expanded);
  return Object.freeze({ setExpanded });
}
