// 欠損ファイルを除いたページが短くても、次の位置があれば読み続ける。
export async function loadMediaPages(readPage) {
  if (typeof readPage !== 'function') throw new TypeError('Media page reader is required.');
  const records = [], ids = new Set();
  let offset = 0;
  for (;;) {
    const page = await readPage(offset);
    // テスト用または旧形式の一覧は一括結果として扱う。
    const items = Array.isArray(page) && offset === 0 ? page : page?.records;
    const next = Array.isArray(page) ? null : page?.nextOffset;
    if (!Array.isArray(items) || (next !== null && (!Number.isSafeInteger(next) || next <= offset || next > 100000))) {
      throw new Error('Invalid media page.');
    }
    for (const record of items) {
      if (!record?.id || ids.has(record.id)) throw new Error('Media list changed.');
      ids.add(record.id); records.push(record);
    }
    if (next === null) return records;
    offset = next;
  }
}
