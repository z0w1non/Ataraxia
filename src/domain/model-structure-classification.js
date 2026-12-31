// ファイル名や取得元に依存せず、構造の組合せから用途候補を求める。
export function classifyModelStructure({ format, metadata = {}, tensorNames = [] } = {}) {
  const names = tensorNames.map(name => name.toLowerCase());
  const has = pattern => names.some(name => pattern.test(name));
  const candidates = [];
  const add = (kind, confidence, evidence) => candidates.push({ kind, confidence, evidence });
  if (format === 'gguf') {
    const architecture = String(metadata['general.architecture'] ?? '').toLowerCase();
    const type = String(metadata['general.type'] ?? '').toLowerCase();
    if (type === 'adapter' || metadata['adapter.type'] === 'lora') add('lora', 'high', ['general.type / adapter.type']);
    else if (architecture === 'whisper' || (has(/encoder\.conv1/) && has(/decoder\.blocks/))) {
      add('transcription', 'high', ['whisper encoder / decoder']);
    } else if (architecture && (Object.entries(metadata).some(([key, value]) => key.endsWith('.pooling_type') && Number(value) > 0)
        || /^(bert|nomic-bert|jina-bert|bge-m3)$/u.test(architecture))) {
      add('embedding', 'medium', ['architecture / pooling']);
      if (has(/output\.weight$/) && !Object.entries(metadata).some(([key, value]) => key.endsWith('.pooling_type') && Number(value) > 0)) {
        add('main', 'medium', ['output weights']);
      }
    } else if (has(/(?:token_embd|tok_embeddings|embed_tokens)\.weight$/) && has(/(?:blk|layers|block)\.\d+\./)) {
      add('main', 'high', ['token embeddings / transformer blocks']);
    } else if (architecture && has(/(?:token_embd|tok_embeddings)\.weight$/)) {
      add('main', 'medium', ['architecture / token embeddings']);
    }
  } else if (format === 'ggml') {
    if (metadata.whisper === true) add('transcription', 'medium', ['whisper header']);
  } else if (format === 'safetensors') {
    const loraDown = has(/(?:lora_down|lora_a|lora\.down)(?:\.[^.]+)?\.weight$/);
    const loraUp = has(/(?:lora_up|lora_b|lora\.up)(?:\.[^.]+)?\.weight$/);
    const control = has(/(?:controlnet_cond_embedding|input_hint_block)/)
      && has(/(?:controlnet_down_blocks|zero_convs)/);
    const diffusion = (has(/(?:diffusion_model|unet|transformer_blocks|double_blocks|joint_blocks|single_blocks)\./)
      && has(/(?:input_blocks|down_blocks|patch_embed|img_in|x_embedder|proj_in|attn)/));
    const temporal = has(/(?:temporal|time_stack|time_blocks|motion_modules|video|t2v|vace|patch_embedding)\./);
    if (loraDown && loraUp) add('lora', 'high', ['paired LoRA weights']);
    else if (control) add('controlnet', 'high', ['conditioning and control blocks']);
    else if (has(/(?:image_encoder|vision_encoder)\./) && has(/(?:mask_decoder|prompt_encoder)\./)) {
      add('segmentation', 'high', ['image encoder / mask decoder']);
    } else if (has(/(?:rrdb|rdb[123]|residual_dense_block)/) && has(/(?:conv_last|conv_hr|conv_up|upsample)/)) {
      add('upscale', 'high', ['residual dense blocks / upsampling']);
    } else if (diffusion) {
      const encoder = has(/(?:cond_stage_model|conditioner\.embedders|text_encoder)\./);
      const vae = has(/(?:first_stage_model|vae)\./);
      if (temporal) add('video', 'high', ['diffusion / temporal blocks']);
      else if (encoder && vae) add('image-checkpoint', 'high', ['diffusion / text encoder / VAE']);
      else if (!encoder && !vae) add('image-diffusion', 'medium', ['diffusion blocks without bundled encoder / VAE']);
      else add('image', 'medium', ['diffusion blocks / partial components']);
    }
    else if (has(/(?:encoder|encoder\.layers)\./) && has(/(?:decoder|decoder\.layers)\./)
        && has(/(?:conv1|conv2|embed_positions)\./) && has(/(?:self_attn|attn)\./)) {
      add('transcription', 'medium', ['encoder / decoder attention']);
    } else if (has(/(?:quant_conv|post_quant_conv)\./) && has(/encoder\./) && has(/decoder\./)) {
      add('vae', 'high', ['encoder / decoder / quantization']);
    } else if (has(/(?:vocoder|generator|hifigan)\./) && has(/(?:ups|upsamples|resblocks)\./)) {
      add('speech', 'medium', ['vocoder / upsampling']);
    } else if (has(/(?:embed_tokens|token_embedding|word_embeddings|shared)\.weight$/)
        && has(/(?:encoder|layers|blocks|block)\./)) {
      add('text-encoder', 'medium', ['token embeddings / encoder blocks']);
    }
  }
  return { format: format ?? 'unknown', candidates };
}
