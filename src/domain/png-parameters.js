// 外部の infotext から安全に扱える基本設定だけを抽出する。
export function parsePngParameters(text) {
  if (typeof text !== 'string' || text.length > 256 * 1024) return null;
  const lines = text.trimEnd().split(/\r?\n/u);
  const settings = lines.pop();
  if (!/^Steps: \d+,/u.test(settings ?? '')) return null;
  const field = name => settings.match(new RegExp('(?:^|, )' + name + ': ([^,]+)', 'u'))?.[1]?.trim();
  const size = field('Size')?.match(/^(\d+)x(\d+)$/u);
  const steps = Number(field('Steps')), cfg = Number(field('CFG scale')), seed = Number(field('Seed'));
  const width = Number(size?.[1]), height = Number(size?.[2]);
  const body = lines.join('\n'), split = body.indexOf('\nNegative prompt: ');
  const prompt = split < 0 ? body : body.slice(0, split);
  const negative = split < 0 ? '' : body.slice(split + 18);
  if (!prompt.trim() || prompt.length > 16000 || negative.length > 16000
      || ![width, height].every(n => Number.isSafeInteger(n) && n >= 64 && n <= 2048 && n % 8 === 0)
      || !Number.isSafeInteger(steps) || steps < 1 || steps > 100 || !Number.isFinite(cfg) || cfg < 0 || cfg > 30
      || !Number.isSafeInteger(seed) || seed < 0) return null;
  const sampler = ({ 'Euler': 'euler', 'Euler a': 'euler_ancestral', 'DPM++ 2M': 'dpmpp_2m', 'DPM++ SDE': 'dpmpp_sde',
    euler: 'euler', euler_ancestral: 'euler_ancestral', dpmpp_2m: 'dpmpp_2m', dpmpp_sde: 'dpmpp_sde' })[field('Sampler')];
  const scheduler = field('Schedule type');
  const hash = field('Model hash');
  return { prompt, negative, width, height, steps, cfg, seed,
    ...(sampler && ['normal', 'karras', 'simple', 'Normal', 'Karras', 'Simple'].includes(scheduler)
      ? { sampling: { sampler, scheduler: scheduler.toLowerCase() } } : {}),
    ...(typeof hash === 'string' && /^[a-f\d]{8,64}$/iu.test(hash) ? { modelSha256: hash.toLowerCase() } : {}) };
}
