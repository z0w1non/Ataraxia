// 親が同一実行中に検証したGUI suiteの選択結果だけを子へ渡す。
export function decodeGuiSuiteSelection(encoded, { suiteId, testFiles }) {
  if (encoded === undefined) return null;
  const value = JSON.parse(encoded);
  const available = new Set(testFiles);
  if (!/^gui-[a-z0-9-]+$/u.test(suiteId) || value?.suiteId !== suiteId
      || !Array.isArray(value.files) || !value.files.length || new Set(value.files).size !== value.files.length
      || value.files.some((file) => typeof file !== 'string' || !available.has(file))) {
    throw new TypeError('共有GUI suite選択が不正です。');
  }
  return value.files;
}
