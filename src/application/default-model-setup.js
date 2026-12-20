export const defaultModelCatalog = Object.freeze([
  Object.freeze({
    kind: 'main', file: 'gemma-4-E4B-it-qat-UD-Q4_K_XL.gguf',
    url: 'https://huggingface.co/unsloth/gemma-4-E4B-it-qat-GGUF/resolve/main/gemma-4-E4B-it-qat-UD-Q4_K_XL.gguf',
    sha256: 'df0fd4ee07072c607c29a0a1cb4f98918426cca12f45a2776bdd6ee6d09a4de3',
    license: 'Apache-2.0', approximateSize: '4.22 GB',
  }),
  Object.freeze({
    kind: 'transcription', file: 'ggml-base.bin',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/0b364b566045a405be7225ee1e415a073e04da77/ggml-base.bin',
    sha256: '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe',
    license: 'MIT', approximateSize: '148 MB',
  }),
  Object.freeze({
    kind: 'embedding', file: 'bge-m3-Q8_0.gguf',
    url: 'https://huggingface.co/gpustack/bge-m3-GGUF/resolve/main/bge-m3-Q8_0.gguf',
    sha256: '950f4a8e5e19477a6d3c26d2f162233c20002c601f75e4b002e3239997821167',
    license: 'MIT', approximateSize: '635 MB',
  }),
]);

export async function setupDefaultModels({ install } = {}) {
  if (typeof install !== 'function') throw new TypeError('Model installation port is required.');
  const results = [];
  for (const model of defaultModelCatalog) results.push(await install(model));
  return results;
}
