const artifactId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
export function validateMediaCheckpoint(name, reference) {
  if (typeof name !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(name)
      || !['image', 'video', 'audio', 'subtitles'].includes(reference?.kind)
      || !artifactId.test(reference?.id ?? '') || !/^[a-f0-9]{64}$/u.test(reference?.sha256 ?? '')) {
    throw new TypeError('Invalid media checkpoint.');
  }
  return { kind: reference.kind, id: reference.id, sha256: reference.sha256 };
}

// セッションの識別子だけをメディアの生成元として保存する。
export function validateMediaOriginSession(value) {
  if (value == null) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some(key => !['project', 'session'].includes(key))
      || typeof value.project !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(value.project)
      || typeof value.session !== 'string' || !/^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(value.session)) {
    throw new TypeError('Invalid media origin session.');
  }
  return { project: value.project, session: value.session };
}
