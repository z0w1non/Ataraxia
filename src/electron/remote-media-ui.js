export function connectRemoteMedia({ document, api, format }) {
  const origin = document.querySelector('#remote-media-origin'), payload = document.querySelector('#remote-media-payload');
  const cost = document.querySelector('#remote-media-cost'), currency = document.querySelector('#remote-media-currency');
  const id = document.querySelector('#remote-media-id'), submit = document.querySelector('#remote-media-submit');
  const record = document.querySelector('#remote-media-record'), list = document.querySelector('#remote-media-list');
  const next = document.querySelector('#remote-media-next');
  const lookup = document.querySelector('#remote-media-lookup'), cancel = document.querySelector('#remote-media-cancel');
  const receive = document.querySelector('#remote-media-receive');
  const abort = document.querySelector('#remote-media-abort'), status = document.querySelector('#remote-media-status');
  if (![origin, payload, cost, currency, id, record, list, next, submit, lookup, cancel, receive, abort, status].every(Boolean)
      || !['list', 'submit', 'lookup', 'cancel', 'receive', 'abort'].every(key => typeof api?.[key] === 'function')) return () => {};
  let busy = false, disposed = false, records = new Map(), cursor = null;
  const update = () => { for (const el of [origin, payload, cost, currency, id, record, list, submit, lookup, cancel, receive]) el.disabled = busy;
    next.disabled = busy || !cursor; abort.disabled = !busy; };
  const load = async after => {
    if (busy) return;
    busy = true; update();
    try {
      const page = await api.list(after);
      if (disposed) return;
      if (!Array.isArray(page?.records)) throw new Error('Invalid saved requests.');
      const entries = page.records;
      cursor = page.next;
      records = new Map(entries.map(item => [item.id, item]));
      const placeholder = document.createElement('option');
      placeholder.value = ''; placeholder.textContent = format('gui_remote_media_record');
      record.replaceChildren(placeholder, ...entries.map(item => {
        const option = document.createElement('option');
        option.value = item.id; option.textContent = item.origin + ' / ' + item.id;
        return option;
      }));
      record.value = ''; status.textContent = format('gui_remote_media_record') + ' / ' + entries.length;
    } catch {
      if (!disposed) { cursor = null; records.clear(); record.replaceChildren(); status.textContent = format('gui_image_goal_failed'); }
    }
    finally { busy = false; if (!disposed) update(); }
  };
  const selectRecord = () => {
    const selected = records.get(record.value);
    if (selected && !busy) { origin.value = selected.origin; id.value = selected.id; }
  };
  const perform = action => async () => {
    if (busy) return;
    busy = true; update();
    try {
      const request = action === 'submit' ? { origin: origin.value.trim(), payload: JSON.parse(payload.value),
        maxCostMinor: Number(cost.value), currency: currency.value.trim() } : { origin: origin.value.trim(), id: id.value.trim() };
      const result = await api[action](request);
      if (!disposed) {
        if (action === 'submit' && result?.id) id.value = result.id;
        status.textContent = result === null ? format('gui_generated_image_cancelled') : JSON.stringify(result, null, 2);
      }
    } catch { if (!disposed) status.textContent = format('gui_image_goal_failed'); }
    finally { busy = false; if (!disposed) update(); }
  };
  const handlers = [[list, () => load(null)], [next, () => load(cursor)], [record, selectRecord], [submit, perform('submit')], [lookup, perform('lookup')], [cancel, perform('cancel')], [receive, perform('receive')],
    [abort, () => { void api.abort(); }]];
  for (const [element, handler] of handlers) element.addEventListener(element === record ? 'change' : 'click', handler);
  update();
  return () => { disposed = true; if (busy) void api.abort();
    for (const [element, handler] of handlers) element.removeEventListener(element === record ? 'change' : 'click', handler); };
}
