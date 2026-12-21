// 読込済みの選択だけを保存し、通信中と読込失敗時の操作を防ぐ。
export function connectSessionSelectionMenu({ details, select, saveButton, load, save, onLoadError, onSaveError, onSaved }) {
  let loaded = false;
  let busy = false;
  const update = () => {
    saveButton.disabled = busy || !loaded || !select.value
      || ![...select.options].some((option) => option.value === select.value && !option.disabled);
  };
  update();
  select.addEventListener('change', update);
  details.addEventListener('toggle', async (event) => {
    if (event.newState !== 'open' || loaded || busy) return;
    busy = true;
    update();
    try {
      await load();
      loaded = true;
    } catch (error) {
      select.replaceChildren();
      onLoadError?.(error);
    } finally {
      busy = false;
      update();
    }
  });
  saveButton.addEventListener('click', async () => {
    update();
    if (saveButton.disabled) return;
    busy = true;
    update();
    try {
      await save(select.value);
      onSaved?.();
    } catch (error) {
      onSaveError?.(error);
    } finally {
      busy = false;
      update();
    }
  });
}
