export const approvedControlnetId = 'controlnet-canny-sdxl-xinsir';
export function approvedControlnetAsset() {
  const id = approvedControlnetId, version = '1271357eda52d54b857c650cacb5b51144643ccb';
  return { id, version, format: 'file', entry: 'controlnet-canny-sdxl.safetensors',
    url: `https://huggingface.co/xinsir/controlnet-canny-sdxl-1.0/resolve/${version}/diffusion_pytorch_model.safetensors`,
    hosts: ['huggingface.co', 'us.aws.cdn.hf.co', 'cas-bridge.xethub.hf.co'],
    sha256: 'bf47cd757ceaf2572c53321329ef819ea38c09a6e3783588387913cd94dff47c',
    bytes: 2502139104, expandedBytes: 2502139104, magic: 'b8b00100', downloadTimeoutMs: 10800000,
    platforms: ['win32'], architectures: ['x64'], license: 'Apache-2.0',
    licenseUrl: 'https://huggingface.co/xinsir/controlnet-canny-sdxl-1.0',
    releaseUrl: `https://huggingface.co/xinsir/controlnet-canny-sdxl-1.0/tree/${version}` };
}
