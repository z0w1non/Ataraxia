import { createReactList } from './react-list.js';

// モデルへ渡す言語名は表示言語から独立させる。
const languages = Object.freeze([
  ['en', 'English'], ['ja', 'Japanese'], ['zh', 'Chinese'], ['ko', 'Korean'],
  ['fr', 'French'], ['de', 'German'], ['es', 'Spanish'], ['it', 'Italian'],
  ['pt', 'Portuguese'], ['ru', 'Russian'], ['ar', 'Arabic'], ['hi', 'Hindi'],
]);

export function getLanguageChoices(locale) {
  const names = new Intl.DisplayNames([locale], { type: 'language' });
  return languages.map(([code, value]) => ({ value, label: names.of(code) ?? value }));
}

export function resolveLanguageChoice(label, choices) {
  return choices.find((choice) => choice.label === label)?.value;
}

// 表示名で検索し、候補の選択だけを入力欄へ反映する共有リスト。
function connectChoiceList(input, list, choices, reactRuntime) {
  const view = createReactList(list, reactRuntime);
  list.className = 'searchable-choice-list';
  list.setAttribute('role', 'listbox');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', list.id);
  let active = -1;
  let visible = [];
  const render = () => view.updateElements(visible.map((choice, index) => reactRuntime.createElement('button', {
    key: choice.value, type: 'button', id: `${list.id}-option-${index}`, tabIndex: -1,
    'data-language-value': choice.value, role: 'option', 'aria-selected': String(index === active),
    onPointerDown: (event) => event.preventDefault(), onClick: () => choose(choice),
  }, choice.label)));
  const close = () => {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute?.('aria-activedescendant');
    active = -1;
  };
  const highlight = (index) => {
    active = index;
    render();
    if (visible[index]) input.setAttribute('aria-activedescendant', `${list.id}-option-${index}`);
  };
  const choose = (choice) => {
    input.value = choice.label;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    close();
  };
  const open = () => {
    if (input.disabled) return;
    const query = input.value.trim().toLocaleLowerCase();
    const search = choices.some((choice) => choice.label === input.value) ? '' : query;
    visible = choices.filter((choice) => choice.label.toLocaleLowerCase().includes(search)
      || choice.value.toLocaleLowerCase().includes(search));
    active = -1;
    render();
    input.removeAttribute?.('aria-activedescendant');
    list.hidden = visible.length === 0;
    input.setAttribute('aria-expanded', String(!list.hidden));
  };
  input.addEventListener('focus', open);
  input.addEventListener('input', open);
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { if (!list.hidden) { event.preventDefault(); close(); } return; }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.hidden) open();
      if (visible.length) highlight(active < 0 ? (event.key === 'ArrowDown' ? 0 : visible.length - 1)
        : (active + (event.key === 'ArrowDown' ? 1 : -1) + visible.length) % visible.length);
    } else if (event.key === 'Enter' && !list.hidden && active >= 0) {
      event.preventDefault();
      choose(visible[active]);
    }
  });
  close();
  return { close, dispose: () => view.dispose() };
}

export function initializeLanguageSelection(input, list, locale, reactRuntime) {
  const choices = getLanguageChoices(locale);
  const choiceList = connectChoiceList(input, list, choices, reactRuntime);
  const select = (value) => { input.value = choices.find((choice) => choice.value === value)?.label ?? ''; };
  const read = () => resolveLanguageChoice(input.value, choices);
  const validate = () => {
    const valid = Boolean(read());
    input.setCustomValidity(valid ? '' : input.dataset.selectionError);
    return valid;
  };
  input.addEventListener('input', validate);
  select('English');
  return Object.freeze({ select, read, validate, dispose: choiceList.dispose });
}

// 設定の保存値は元のselectに保持し、表示と検索には現在の言語の名称を使う。
export function connectSearchableLanguageSelect(select, errorText, reactRuntime) {
  const document = select.ownerDocument;
  const input = document.createElement('input');
  const list = document.createElement('div');
  input.id = `${select.id}-search`;
  input.className = 'ui-input';
  list.id = `${select.id}-choices`;
  input.autocomplete = 'off';
  input.required = true;
  const labels = [...select.options].map((option) => ({ value: option.value, label: option.textContent.trim() }));
  const choices = connectChoiceList(input, list, labels, reactRuntime);
  const label = document.querySelector(`label[for="${select.id}"]`);
  if (label) {
    if (label.textContent?.trim()) select.setAttribute('aria-label', label.textContent.trim());
    label.htmlFor = input.id;
  }
  select.after(input, list);
  select.hidden = true;
  const sync = () => {
    input.value = labels.find((item) => item.value === select.value)?.label ?? '';
    input.setCustomValidity('');
    input.disabled = select.disabled;
    choices.close();
  };
  const validate = () => {
    const choice = labels.find((item) => item.label === input.value);
    input.setCustomValidity(choice ? '' : errorText);
    return choice;
  };
  input.addEventListener('input', validate);
  input.addEventListener('change', () => {
    const choice = validate();
    if (!choice) { input.reportValidity(); return; }
    if (select.value !== choice.value) {
      select.value = choice.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  select.addEventListener('change', sync);
  const observer = new MutationObserver(sync);
  observer.observe(select, { attributes: true, attributeFilter: ['disabled'] });
  sync();
  return Object.freeze({ sync, dispose() { observer.disconnect(); choices.dispose(); } });
}
