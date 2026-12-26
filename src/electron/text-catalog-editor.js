import { connectSchemaArgumentEditor } from './schema-argument-editor.js';

export function connectTextCatalogEditor({ json, kind, translate }) {
  const document = json.ownerDocument;
  const root = document.createElement('div');
  const proxyDetails = document.createElement('details');
  proxyDetails.hidden = true;
  const proxy = document.createElement('textarea');
  proxy.setAttribute('aria-label', translate('詳細編集'));
  proxyDetails.append(proxy);
  root.append(proxyDetails);
  (json.closest('details') ?? json.parentElement).before(root);
  const editor = connectSchemaArgumentEditor({ input: proxy, translate, onChange(value) {
    const result = kind === 'profile-catalog' ? { ...source, profiles: value.entries, default_profile_id: value.defaultId } : value.entries;
    json.value = JSON.stringify(result, null, 2);
    lastRaw = json.value;
  } });
  const text = (title, multiline = false) => ({ type: 'string', title: translate(title),
    ...(multiline ? { format: 'multiline' } : {}) });
  const profile = { type: 'object', properties: { id: text('規則ID'), name: text('名前'),
    description: text('説明', true), instructions: text('指示', true) },
  required: ['id', 'name', 'description', 'instructions'] };
  const component = { type: 'object', properties: { id: text('規則ID'), name: text('名前'),
    content: text('本文', true), order: { type: 'integer', title: translate('表示順'), minimum: 0, maximum: 1000000 },
    enabled: { type: 'boolean', title: translate('有効') },
    roles: { type: 'array', title: translate('適用ロール'), items: text('ロールID') } },
  required: ['id', 'name', 'content', 'order', 'enabled', 'roles'] };
  const server = { type: 'object', properties: { id: text('規則ID'), name: text('名前'),
    enabled: { type: 'boolean', title: translate('有効') },
    ...(kind === 'mcp' ? {
      transport: { type: 'string', title: translate('接続方式'), enum: ['streamable-http', 'stdio'] },
      endpoint: text('接続先'), command_id: text('許可コマンドID'),
      arguments: { type: 'array', title: translate('引数'), items: text('引数') },
      environment_variable_names: { type: 'array', title: translate('環境変数名'), items: text('環境変数名') },
      oauth_client_id: text('OAuth クライアントID'),
    } : { spec_url: text('仕様のURL') }) },
  required: ['id', 'name', 'enabled', ...(kind === 'openapi' ? ['spec_url'] : ['transport'])] };
  const entry = kind === 'components' ? component : ['mcp', 'openapi'].includes(kind) ? server : profile;
  const schema = { type: 'object', properties: { entries: { type: 'array', title: translate('項目'),
    items: entry, maxItems: ['mcp', 'openapi'].includes(kind) ? 32 : 64 }, ...(kind === 'profile-catalog'
    ? { defaultId: text('既定のプロフィールID') } : {}) },
  required: ['entries', ...(kind === 'profile-catalog' ? ['defaultId'] : [])], additionalProperties: false };
  let source;
  let lastRaw;
  function sync() {
    lastRaw = json.value;
    try {
      source = JSON.parse(lastRaw);
      const value = kind === 'profile-catalog' ? { entries: source.profiles, defaultId: source.default_profile_id ?? '' }
        : { entries: source };
      editor.load(schema, value);
    } catch { source = undefined; editor.load(null); }
  }
  json.addEventListener('input', sync);
  return {
    load: sync,
    focus() { root.querySelector('input, select, textarea, button')?.focus(); },
    read() {
      if (lastRaw !== json.value) sync();
      if (source === undefined) throw new TypeError('Invalid catalog.');
      const value = editor.read();
      const result = kind === 'profile-catalog' ? { ...source, profiles: value.entries, default_profile_id: value.defaultId }
        : value.entries;
      json.value = JSON.stringify(result, null, 2);
      lastRaw = json.value;
      return result;
    },
  };
}
