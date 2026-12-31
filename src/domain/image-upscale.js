const imageId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
const modelId = /^[a-z][a-z0-9-]{0,63}$/u;

export function validateImageUpscale(input) {
  if (!input || typeof input.imageId !== 'string' || typeof input.modelId !== 'string'
      || !imageId.test(input.imageId) || !modelId.test(input.modelId)
      || ![2, 4].includes(input.scale)) throw new TypeError('Invalid image upscale request.');
  return { operation: 'upscale', imageId: input.imageId, modelId: input.modelId, scale: input.scale };
}

export function createComfyUpscaleWorkflow({ filename, referenceName, outputPrefix, width, height }) {
  if (!/^[a-f0-9]{64}\.safetensors$/u.test(filename ?? '')
      || !/^ataraxia-input-[a-f0-9-]{36}\.png$/u.test(referenceName ?? '')
      || !/^ataraxia-[a-f0-9-]{16,64}$/u.test(outputPrefix ?? '')
      || ![width, height].every(n => Number.isSafeInteger(n) && n >= 64 && n <= 2048 && n % 8 === 0)) {
    throw new TypeError('Invalid upscale assets.');
  }
  return {
    '1': { class_type: 'LoadImage', inputs: { image: referenceName } },
    '2': { class_type: 'UpscaleModelLoader', inputs: { model_name: filename } },
    '3': { class_type: 'ImageUpscaleWithModel', inputs: { upscale_model: ['2', 0], image: ['1', 0] } },
    '4': { class_type: 'ImageScale', inputs: { image: ['3', 0], upscale_method: 'lanczos', width, height, crop: 'disabled' } },
    '7': { class_type: 'SaveImage', inputs: { images: ['4', 0], filename_prefix: outputPrefix } }
  };
}
