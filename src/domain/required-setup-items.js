// 初期セットアップで必ず導入する資産。表示順もこの順序に固定する。
export const requiredSetupLibraries = Object.freeze([
  Object.freeze({ backend: 'llama-cpp', id: 'llama-default', name: 'llama.cpp' }),
]);
export const setupLibraries = Object.freeze([
  ...requiredSetupLibraries,
  Object.freeze({ backend: 'koboldcpp', id: 'local-default', name: 'KoboldCpp' }),
]);
export const requiredSetupModelFile = 'gemma-4-12b-it-Q4_K_M.gguf';
export function requiredSetupModelIndex(catalog) {
  const index = catalog.findIndex(model => model.file === requiredSetupModelFile);
  if (index < 0) throw new Error('Required setup model is missing from the catalog.');
  return index;
}
