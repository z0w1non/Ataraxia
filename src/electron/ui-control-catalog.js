const CONTROL_CLASSES = Object.freeze({
  button: 'ui-button',
  input: 'ui-input',
  select: 'ui-select',
  textarea: 'ui-textarea',
  option: 'ui-option',
  label: 'ui-label',
  dialog: 'ui-dialog',
  fieldset: 'ui-group',
  details: 'ui-disclosure',
  summary: 'ui-disclosure-trigger',
});

export function createUiControlElement(documentRef, tagName) {
  const className = CONTROL_CLASSES[tagName];
  if (!className || typeof documentRef?.createElement !== 'function') {
    throw new TypeError('A supported HTML control element and document are required.');
  }
  const element = documentRef.createElement(tagName);
  element.classList.add(className);
  return element;
}
