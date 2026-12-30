import { createComfyImageWorkflow } from './comfy-image-workflow.js';

const samplers = ['euler', 'euler_ancestral', 'dpmpp_2m', 'dpmpp_sde'];
const schedulers = ['normal', 'karras', 'simple'];
const editNodes = ['LoadImage', 'VAEEncode', 'VAEEncodeForInpaint', 'SolidMask', 'MaskComposite', 'ImageCompositeMasked', 'ImagePadForOutpaint'];
export const isWorkflowId = id => typeof id === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(id);
export function validateSampling(value) {
  if (!samplers.includes(value?.sampler) || !schedulers.includes(value?.scheduler)) throw new TypeError('Unsupported sampling.');
  return { sampler: value.sampler, scheduler: value.scheduler };
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}
// ComfyUI の API 形式ではノード番号が任意なので、接続から役割を特定する。
function normalizeNodeIds(graph) {
  if (!graph || typeof graph !== 'object' || Array.isArray(graph)
      || !Object.keys(graph).every(id => /^(?:0|[1-9]\d{0,8})$/u.test(id))) throw new TypeError('Invalid workflow nodes.');
  const mapping = new Map(), used = new Set();
  function bind(role, id, type) {
    if (typeof id !== 'string' || graph[id]?.class_type !== type || used.has(id)) throw new TypeError('Invalid workflow connection.');
    mapping.set(String(role), id); used.add(id); return graph[id].inputs ?? {};
  }
  const link = value => Array.isArray(value) && value.length === 2 && Number.isSafeInteger(value[1]) ? value[0] : null;
  const saveId = Object.keys(graph).find(id => graph[id]?.class_type === 'SaveImage');
  const save = bind(7, saveId, 'SaveImage');
  let decodeId = link(save.images), composite;
  if (graph[decodeId]?.class_type === 'ImageCompositeMasked') {
    composite = decodeId;
    decodeId = link(graph[composite].inputs?.source);
  }
  const decode = bind(6, decodeId, 'VAEDecode');
  const sampler = bind(5, link(decode.samples), 'KSampler');
  bind(1, link(decode.vae), 'CheckpointLoaderSimple');
  let modelId = link(sampler.model);
  const chain = [], seen = new Set();
  while (graph[modelId]?.class_type === 'LoraLoader') {
    if (seen.has(modelId)) throw new TypeError('Cyclic LoRA chain.');
    seen.add(modelId); chain.push(modelId); modelId = link(graph[modelId].inputs?.model);
  }
  chain.reverse().forEach((id, index) => bind(index === 0 ? 20 : 1000 + index, id, 'LoraLoader'));
  let positive = sampler.positive, negative = sampler.negative;
  const conditioningId = link(positive);
  if (graph[conditioningId]?.class_type === 'ControlNetApplyAdvanced') {
    const conditioning = bind(23, conditioningId, 'ControlNetApplyAdvanced');
    bind(22, link(conditioning.control_net), 'ControlNetLoader');
    bind(21, link(conditioning.image), 'LoadImage');
    positive = conditioning.positive; negative = conditioning.negative;
  }
  bind(2, link(positive), 'CLIPTextEncode');
  bind(3, link(negative), 'CLIPTextEncode');
  const latentId = link(sampler.latent_image), latentType = graph[latentId]?.class_type;
  if (latentType === 'EmptyLatentImage') bind(4, latentId, latentType);
  else if (latentType === 'VAEEncode') {
    const latent = bind(4, latentId, latentType);
    bind(8, link(latent.pixels), 'LoadImage');
  } else if (latentType === 'VAEEncodeForInpaint') {
    const latent = bind(4, latentId, latentType);
    if (graph[link(latent.pixels)]?.class_type === 'ImagePadForOutpaint') {
      const padding = bind(9, link(latent.pixels), 'ImagePadForOutpaint');
      bind(8, link(padding.image), 'LoadImage');
      bind(10, composite, 'ImageCompositeMasked');
    } else {
      bind(8, link(latent.pixels), 'LoadImage');
      const maskId = link(latent.mask), mask = bind(11, maskId, 'MaskComposite');
      bind(9, link(mask.destination), 'SolidMask'); bind(10, link(mask.source), 'SolidMask');
      bind(12, composite, 'ImageCompositeMasked');
    }
  } else throw new TypeError('Invalid workflow latent.');
  if (used.size !== Object.keys(graph).length) throw new TypeError('Unused workflow nodes.');
  const reverse = new Map([...mapping].map(([role, id]) => [id, role]));
  return Object.fromEntries([...mapping].map(([role, id]) => {
    const node = graph[id];
    if (node._meta !== undefined && (!node._meta || typeof node._meta !== 'object' || Array.isArray(node._meta)
        || Object.keys(node._meta).some(key => key !== 'title') || typeof node._meta.title !== 'string'
        || node._meta.title.length > 256)) throw new TypeError('Invalid workflow metadata.');
    const inputs = Object.fromEntries(Object.entries(node.inputs ?? {}).map(([key, value]) => [key,
      Array.isArray(value) && value.length === 2 && reverse.has(value[0]) ? [reverse.get(value[0]), value[1]] : value]));
    const { _meta, ...definition } = node;
    return [role, { ...definition, inputs }];
  }));
}
// 許可した文章画像工程の構造だけを受け入れ、実行時にはグラフを再構成する。
export function inspectImageWorkflow(graph) {
  const nodes = Object.values(graph ?? {});
  const missing = [...new Set(nodes.map(node => node?.class_type).filter(type =>
    typeof type === 'string' && !['CheckpointLoaderSimple', 'CLIPTextEncode', 'EmptyLatentImage', 'KSampler', 'VAEDecode', 'SaveImage',
      'LoraLoader', 'ControlNetLoader', 'ControlNetApplyAdvanced', ...editNodes].includes(type)))];
  if (missing.length) throw Object.assign(new TypeError('Unsupported workflow nodes.'), { code: 'WORKFLOW_UNSUPPORTED_NODES',
    nodes: missing.filter(type => /^[A-Za-z][A-Za-z0-9_]{0,63}$/u.test(type)).slice(0, 20) });
  graph = normalizeNodeIds(graph);
  const sampling = validateSampling({ sampler: graph?.['5']?.inputs?.sampler_name, scheduler: graph?.['5']?.inputs?.scheduler });
  const checkpoint = graph?.['1']?.inputs?.ckpt_name, prefix = graph?.['7']?.inputs?.filename_prefix;
  if (typeof prefix !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/u.test(prefix)) throw new TypeError('Invalid workflow output.');
  const mode = !graph?.['8'] ? 'text' : graph?.['9']?.class_type === 'ImagePadForOutpaint' ? 'outpaint'
    : graph?.['9']?.class_type === 'SolidMask' ? 'region' : 'reference';
  const request = { prompt: graph?.['2']?.inputs?.text, negative: graph?.['3']?.inputs?.text,
    width: mode === 'text' ? graph?.['4']?.inputs?.width : mode === 'region' ? graph?.['9']?.inputs?.width : 2048,
    height: mode === 'text' ? graph?.['4']?.inputs?.height : mode === 'region' ? graph?.['9']?.inputs?.height : 2048,
    seed: graph?.['5']?.inputs?.seed, steps: graph?.['5']?.inputs?.steps, cfg: graph?.['5']?.inputs?.cfg };
  if (mode !== 'text') {
    request.edit = { mode, denoise: graph?.['5']?.inputs?.denoise };
    if (mode === 'outpaint') {
      const { left, top, right, bottom } = graph['9'].inputs ?? {};
      request.edit.padding = { left, top, right, bottom };
    }
    if (mode === 'region') {
      const { x, y } = graph['11']?.inputs ?? {};
      const { width, height } = graph['10']?.inputs ?? {};
      request.edit.region = { x, y, width, height };
    }
  }
  const assets = {};
  let control;
  const loras = [];
  for (let index = 0; ; index++) {
    const node = graph[index === 0 ? '20' : String(1000 + index)];
    if (!node) break;
    const input = node.inputs, filename = input.lora_name;
    if (typeof filename !== 'string' || !/^[a-f0-9]{64}\.safetensors$/u.test(filename)) throw new TypeError('Invalid workflow LoRA.');
    loras.push({ id: 'selected', filename, sha256: filename.slice(0, 64), strength: input.strength_model });
  }
  if (loras.length === 1) {
    const { sha256, strength } = loras[0];
    assets.lora = { sha256, strength }; request.lora = { id: 'selected', strength };
  } else if (loras.length) {
    assets.loras = loras.map(({ sha256, strength }) => ({ sha256, strength }));
    request.loras = loras.map(({ id, strength }) => ({ id, strength }));
  }
  if (graph['23']) {
    const input = graph['23'].inputs, filename = graph['22'].inputs.control_net_name, referenceName = graph['21'].inputs.image;
    if (typeof filename !== 'string' || !/^[a-f0-9]{64}\.safetensors$/u.test(filename)) throw new TypeError('Invalid workflow ControlNet.');
    assets.control = { sha256: filename.slice(0, 64), strength: input.strength, start: input.start_percent, end: input.end_percent };
    control = { id: 'selected', imageId: '12345678-1234-4234-8234-123456789abc', filename, referenceName,
      strength: input.strength, start: input.start_percent, end: input.end_percent };
    request.control = { id: control.id, imageId: control.imageId, strength: control.strength, start: control.start, end: control.end };
  }
  const expected = createComfyImageWorkflow(request, { checkpoint, outputPrefix: 'ataraxia-1234567890123456',
    referenceName: graph?.['8']?.inputs?.image, loras, control });
  Object.assign(expected['5'].inputs, { sampler_name: sampling.sampler, scheduler: sampling.scheduler });
  expected['7'].inputs.filename_prefix = prefix;
  if (JSON.stringify(canonical(graph)) !== JSON.stringify(canonical(expected))) throw new TypeError('Unsupported workflow structure.');
  return { mode, sampling, checkpoint, assets, example: request };
}
