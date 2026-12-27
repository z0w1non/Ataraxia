const artifactId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
export function validateMediaCheckpoint(name, reference) {
  if (typeof name !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(name)
      || !['image', 'video', 'audio', 'subtitles'].includes(reference?.kind)
      || !artifactId.test(reference?.id ?? '') || !/^[a-f0-9]{64}$/u.test(reference?.sha256 ?? '')) {
    throw new TypeError('Invalid media checkpoint.');
  }
  return { kind: reference.kind, id: reference.id, sha256: reference.sha256 };
}

