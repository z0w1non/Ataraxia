// 読込済みの候補に存在する値だけを保存できる。
export function canSaveSessionSelection({ options, value, loaded, busy }) {
  return Boolean(loaded && !busy && value && Array.isArray(options)
    && options.some((option) => option.value === value && !option.disabled));
}
