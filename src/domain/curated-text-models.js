import { additionalTextModelRows } from './curated-text-model-additions.js';
import { textModelVariantRows } from './curated-text-model-variants.js';
import { additionalQuantizationRows } from './curated-text-model-quantizations.js';

// 公開 GGUF の固定コミットと LFS 指紋。KV は容量計画用の概算値。
const rows = [
  ['Qwen3 14B Abliterated', 'qwen', 'bartowski/huihui-ai_Qwen3-14B-abliterated-GGUF', '623c0f3fc42a4699d4583fb16e022942c003d1b7',
    'huihui-ai_Qwen3-14B-abliterated-Q4_K_M.gguf', 9001749568, 'd76889059a3bfab30bc565012a0184827ff2bdc10197f6babc24541b98451dbe', 'apache-2.0', 'huihui-ai/Qwen3-14B-abliterated', 'derivative', 262144, ['general', 'roleplay']],
  ['Dolphin 2.0 Mistral 7B', 'mistral', 'TheBloke/dolphin-2.0-mistral-7B-GGUF', '3b345ee148d25b2da209c6166e855dc4845fcb4e',
    'dolphin-2.0-mistral-7b.Q4_K_M.gguf', 4368438944, 'da445cc2e04f939ef27f2aca2da025e9d78b7a326826e1b19b22fae90d251705', 'apache-2.0', 'cognitivecomputations/dolphin-2.0-mistral-7b', 'derivative', 131072, ['general', 'roleplay']],
  ['Gemma 4 E4B', 'gemma', 'unsloth/gemma-4-E4B-it-qat-GGUF', '8c5a9e4fd5482e2be20fe0bf013b4c262a8f4265',
    'gemma-4-E4B-it-qat-UD-Q4_K_XL.gguf', 4215695776, 'df0fd4ee07072c607c29a0a1cb4f98918426cca12f45a2776bdd6ee6d09a4de3', 'apache-2.0', 'google/gemma-4-E4B-it-qat', 'third-party', 131072, ['general', 'work', 'roleplay']],
  ['Qwen3 4B', 'qwen', 'Qwen/Qwen3-4B-GGUF', 'bc640142c66e1fdd12af0bd68f40445458f3869b',
    'Qwen3-4B-Q4_K_M.gguf', 2497280256, '7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5', 'apache-2.0', 'Qwen/Qwen3-4B', 'official', 131072, ['general', 'work', 'roleplay']],
  ['Qwen3 14B', 'qwen', 'Qwen/Qwen3-14B-GGUF', '530227a7d994db8eca5ab5ced2fb692b614357fd',
    'Qwen3-14B-Q4_K_M.gguf', 9001752960, '500a8806e85ee9c83f3ae08420295592451379b4f8cf2d0f41c15dffeb6b81f0', 'apache-2.0', 'Qwen/Qwen3-14B', 'official', 262144, ['general', 'work', 'roleplay']],
  ['Llama 3.2 3B Instruct', 'llama', 'bartowski/Llama-3.2-3B-Instruct-GGUF', '5ab33fa94d1d04e903623ae72c95d1696f09f9e8',
    'Llama-3.2-3B-Instruct-Q4_K_M.gguf', 2019377696, '6c1a2b41161032677be168d354123594c0e6e67d2b9227c84f296ad037c728ff', 'llama3.2', 'meta-llama/Llama-3.2-3B-Instruct', 'third-party', 131072, ['general', 'work', 'roleplay']],
  ['Mistral 7B Instruct v0.3', 'mistral', 'bartowski/Mistral-7B-Instruct-v0.3-GGUF', '61fd4167fff3ab01ee1cfe0da183fa27a944db48',
    'Mistral-7B-Instruct-v0.3-Q4_K_M.gguf', 4372812000, '1270d22c0fbb3d092fb725d4d96c457b7b687a5f5a715abe1e818da303e562b6', 'apache-2.0', 'mistralai/Mistral-7B-Instruct-v0.3', 'third-party', 131072, ['general', 'work', 'roleplay']],
  ['DeepSeek R1 Distill Qwen 7B', 'deepseek', 'bartowski/DeepSeek-R1-Distill-Qwen-7B-GGUF', '361004151d4f4f6b446dc5e6d46fbf4422a80d5f',
    'DeepSeek-R1-Distill-Qwen-7B-Q4_K_M.gguf', 4683073504, '731ece8d06dc7eda6f6572997feb9ee1258db0784827e642909d9b565641937b', '', 'deepseek-ai/DeepSeek-R1-Distill-Qwen-7B', 'third-party', 131072, ['work']],
];
const additions = additionalTextModelRows.map(([family, repository, revision, file, bytes, sha256, license, base, distribution,
  kvBytesPerToken, purposes]) => [family + ' / ' + file.replace(/\.gguf$/iu, ''), family, repository, revision, file,
  bytes, sha256, license, base, distribution, kvBytesPerToken, purposes]);
const variants = textModelVariantRows.map(([family, repository, revision, file, bytes, sha256, license,
  base, distribution, kvBytesPerToken, purposes]) => [family + ' / ' + file.replace(/\.gguf$/iu, ''), family,
  repository, revision, file, bytes, sha256, license, base, distribution, kvBytesPerToken, purposes]);
variants.push(...additionalQuantizationRows.map(([family, repository, revision, file, bytes, sha256, license,
  base, distribution, kvBytesPerToken, purposes]) => [family + ' / ' + file.replace(/\.gguf$/iu, ''), family,
  repository, revision, file, bytes, sha256, license, base, distribution, kvBytesPerToken, purposes]));
// 第三者による量子化でも、元の系列の公式モデルを使用する候補を区別する。
const officialUpstreamRepositories = new Set([
  'ggml-org/gemma-4-26B-A4B-it-GGUF',
  'mradermacher/granite-8b-code-instruct-4k-i1-GGUF',
  'bartowski/Llama-3.2-3B-Instruct-GGUF', 'bartowski/Mistral-7B-Instruct-v0.3-GGUF',
  'bartowski/DeepSeek-R1-Distill-Qwen-7B-GGUF', 'unsloth/Llama-3.3-70B-Instruct-GGUF',
  'unsloth/Mistral-Small-3.2-24B-Instruct-2506-GGUF', 'unsloth/gemma-4-12b-it-GGUF',
  'bartowski/Meta-Llama-3.1-8B-Instruct-GGUF', 'unsloth/Phi-4-mini-instruct-GGUF',
  'MaziyarPanahi/Yi-1.5-6B-Chat-GGUF', 'mradermacher/Olmo-3.1-32B-Instruct-i1-GGUF',
  'bartowski/c4ai-command-r-08-2024-GGUF', 'bartowski/Falcon3-10B-Instruct-GGUF',
  'lmstudio-community/Codestral-22B-v0.1-GGUF', 'mradermacher/internlm3-8b-instruct-i1-GGUF',
  'second-state/StarCoder2-3B-GGUF', 'bartowski/codegemma-2b-GGUF',
  'unsloth/Devstral-Small-2-24B-Instruct-2512-GGUF', 'TheBloke/deepseek-coder-6.7B-instruct-GGUF',
  'TheBloke/CodeLlama-7B-Instruct-GGUF', 'unsloth/Qwen3-Coder-30B-A3B-Instruct-GGUF',
  'elyza/Llama-3-ELYZA-JP-8B-GGUF', 'mmnga-o/Qwen3-Swallow-8B-RL-v0.2-gguf',
  'DevQuasar-10/rinna.gemma-2-baku-2b-GGUF', 'mmnga/karakuri-lm-8x7b-instruct-v0.1-gguf',
  'ggml-org/gpt-oss-20b-GGUF', 'unsloth/GLM-4.7-Flash-GGUF',
  'dphn/Dolphin3.0-Llama3.1-8B-GGUF', 'TheBloke/Airoboros-c34B-2.1-GGUF',
  'unsloth/NVIDIA-Nemotron-3.5-Bolt-E4B-GGUF',
]);
const upstreamOverrides = {
  'elyza/Llama-3-ELYZA-JP-8B-GGUF': 'elyza/Llama-3-ELYZA-JP-8B',
  'mmnga/karakuri-lm-8x7b-instruct-v0.1-gguf': 'karakuri-ai/karakuri-lm-8x7b-instruct-v0.1',
  'dphn/Dolphin3.0-Llama3.1-8B-GGUF': 'dphn/Dolphin3.0-Llama3.1-8B',
};
const parentFamilies = { 'Qwen-Coder': 'Qwen', 'Code-Llama': 'Llama', 'CodeGemma': 'Gemma',
  'Granite-Code': 'Granite', 'DeepSeek-Coder': 'DeepSeek' };
const canonicalFamilies = new Map(['Mistral', 'Llama', 'Qwen', 'Gemma', 'DeepSeek', 'GLM', 'Phi', 'Command-R',
  'Falcon', 'Granite', 'OLMo', 'Yi', 'InternLM', 'EXAONE', 'Aya'].map(name => [name.toLowerCase(), name]));
export const curatedTextModels = Object.freeze([...rows, ...additions, ...variants].map(([label, family, repository, revision, file, bytes, sha256, license,
  base, distribution, kvBytesPerToken, purposes]) => Object.freeze({ label, family: canonicalFamilies.get(family.toLowerCase()) ?? family, repository, revision, file, bytes, sha256,
  license, base: upstreamOverrides[repository] ?? base, distribution, officialUpstream: distribution === 'official'
    || officialUpstreamRepositories.has(repository), familyRoot: parentFamilies[family] ?? canonicalFamilies.get(family.toLowerCase()) ?? family,
  kvBytesPerToken, purposes, quantization: file.match(/(?:^|[._-])(IQ[\w_]+|Q[\w_]+|MXFP4)\.gguf$/iu)?.[1] ?? '',
  backend: 'koboldcpp', pageUrl: 'https://huggingface.co/' + repository,
  licenseUrl: 'https://huggingface.co/' + repository + '/blob/' + revision + '/README.md',
  url: 'https://huggingface.co/' + repository + '/resolve/' + revision + '/' + file })));
