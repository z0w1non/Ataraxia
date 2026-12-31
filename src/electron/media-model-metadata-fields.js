// 空欄を数値の 0 や未確認のライセンス名に変換しない。
export function readMediaModelMetadata(value) {
  const optional = key => String(value(key) ?? '').trim() || null;
  const gib = key => {
    const raw = optional(key);
    return raw === null ? null : Math.round(Number(raw) * 1024 ** 3);
  };
  return { version: optional('version'), license: optional('license'), ram_bytes: gib('ram'), vram_bytes: gib('vram') };
}

export function mediaModelDisplayName(model) {
  return [model.label ?? model.id, model.version].filter(Boolean).join(' / ');
}

// ファイル名に明示された v1.2 形式だけを候補として表示する。
export function inferMediaModelVersion(filename) {
  const stem = String(filename).split(/[\\/]/u).at(-1).replace(/\.[^.]+$/u, '');
  return stem.match(/(?:^|[ _-])(v\d+(?:\.\d+)*)(?=$|[ _-])/iu)?.[1] ?? '';
}
