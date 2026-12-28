export const approvedLoraId = 'sdxl-lora-pokemon-nikkod';
export function approvedLoraAsset() {
  const id = approvedLoraId, version = '7080b1e9d5dbe8000489f5952246a8bb8f6a20dc';
  return { id, version, format: 'file', entry: 'sdxl-lora-pokemon.safetensors',
    url: `https://huggingface.co/nikkod/sd-pokemon-model-lora-sdxl/resolve/${version}/pytorch_lora_weights.safetensors`,
    hosts: ['huggingface.co', 'us.aws.cdn.hf.co', 'cas-bridge.xethub.hf.co'],
    sha256: '8f4e5bdc40a4994bac3755e5b95945079d4260c8e5455385db6b499081252292',
    bytes: 10915240, expandedBytes: 10915240, magic: 'a04d0100', downloadTimeoutMs: 600000,
    platforms: ['win32'], architectures: ['x64'], license: 'CreativeML Open RAIL-M',
    licenseUrl: 'https://huggingface.co/nikkod/sd-pokemon-model-lora-sdxl',
    releaseUrl: `https://huggingface.co/nikkod/sd-pokemon-model-lora-sdxl/tree/${version}` };
}
