// これらの関数は検証用レンダラー内で実行する。
export async function prepareStructuredStateRestart(names) {
  const api = window.ataraxia.structuredState;
  const original = await api.catalog();
  const catalog = await api.saveCatalog({ schema_version: 1, definitions: [
    { id: 'progress', name: '作業進捗', description: '合成検証', schema: { type: 'integer', minimum: 0, maximum: 100 }, initial_value: 0 },
    { id: 'affinity', name: '関係', description: '合成検証', schema: { type: 'string', maxLength: 20 }, initial_value: 'neutral' },
  ] }, original);
  for (const name of names) await window.ataraxia.projects.create(name);
  const sessions = [
    await window.ataraxia.sessions.create(names[0], '進捗'),
    await window.ataraxia.sessions.create(names[0], '別セッション'),
    await window.ataraxia.sessions.create(names[1], '関係'),
  ];
  await api.configure(names[0], sessions[0].id, ['progress'], { progress: 42 }, 0);
  await api.configure(names[0], sessions[1].id, ['progress', 'affinity'], { progress: 7, affinity: 'friendly' }, 0);
  await api.configure(names[1], sessions[2].id, ['affinity'], { affinity: 'close' }, 0);
  return { names, sessions: sessions.map((session) => session.id), original, catalog };
}

export async function verifyStructuredStateRestart(marker) {
  const api = window.ataraxia.structuredState;
  const { names, sessions, original, catalog } = marker;
  try {
    const first = await api.get(names[0], sessions[0]);
    const second = await api.get(names[0], sessions[1]);
    const third = await api.get(names[1], sessions[2]);
    const matches = JSON.stringify(await api.catalog()) === JSON.stringify(catalog)
      && JSON.stringify(first.state.selected_ids) === JSON.stringify(['progress'])
      && first.state.values.progress === 42
      && JSON.stringify(second.state.selected_ids) === JSON.stringify(['progress', 'affinity'])
      && second.state.values.progress === 7 && second.state.values.affinity === 'friendly'
      && JSON.stringify(third.state.selected_ids) === JSON.stringify(['affinity'])
      && third.state.values.affinity === 'close' && !Object.hasOwn(third.state.values, 'progress');
    let rejected = false;
    try { await api.configure(names[0], sessions[0], ['progress'], { progress: 101 }, first.state.revision); }
    catch { rejected = true; }
    return matches && rejected && JSON.stringify((await api.get(names[0], sessions[0])).state) === JSON.stringify(first.state);
  } finally {
    for (const name of names) await window.ataraxia.projects.delete(name);
    await api.saveCatalog(original, catalog);
  }
}
