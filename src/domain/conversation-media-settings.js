import { validateOtherMediaDefaults } from './conversation-other-media-settings.js';

// 会話生成で継承する入力値。プロンプトと素材参照は依頼ごとに指定する。
const keys = Object.freeze({ image: ['modelId', 'width', 'height', 'steps', 'cfg', 'seed', 'negative'],
  video: ['modelId', 'width', 'height', 'frames', 'steps', 'cfg', 'seed', 'negative', 'wanA14b'] });

export function validateConversationMediaSettings(input) {
  if (input === undefined) return undefined;
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('Invalid conversation media settings.');
  }
  const result = {};
  for (const [kind, settings] of Object.entries(input)) {
    if (!Object.hasOwn(keys, kind)) { result[kind] = validateOtherMediaDefaults(kind, settings); continue; }
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)
        || Object.keys(settings).some(key => !keys[kind].includes(key))) throw new TypeError('Invalid media defaults.');
    for (const [key, value] of Object.entries(settings)) {
      // 資産の完全性は選択された動画モデルの生成リクエスト検証時に確認する。
      const valid = key === 'wanA14b' ? value !== null && typeof value === 'object' && !Array.isArray(value)
        : key === 'modelId' ? (kind === 'video' && value === null) || (typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/u.test(value))
        : key === 'negative' ? typeof value === 'string' && value.length <= 16000
        : key === 'cfg' ? Number.isFinite(value) && value >= (kind === 'video' ? 1 : 0) && value <= (kind === 'video' ? 10 : 30)
        : key === 'seed' ? Number.isSafeInteger(value) && value >= 0 && (kind !== 'video' || value <= 0xffffffff)
        : key === 'steps' ? Number.isSafeInteger(value) && value >= (kind === 'video' ? 4 : 1) && value <= (kind === 'video' ? 40 : 100)
        : key === 'frames' ? Number.isSafeInteger(value) && value >= 9 && value <= 97 && value % 8 === 1
        : Number.isSafeInteger(value) && value >= (kind === 'video' ? 256 : 64) && value <= (kind === 'video' ? 768 : 2048)
          && value % (kind === 'video' ? 32 : 8) === 0;
      if (!valid) throw new TypeError('Invalid media default: ' + key);
    }
    result[kind] = structuredClone(settings);
  }
  return result;
}

// 存在する項目を優先する。0 や空文字も明示指定として保持する。
export function inheritConversationMediaSettings(kind, overrides = {}, defaults) {
  if (!keys[kind] || !overrides || typeof overrides !== 'object' || Array.isArray(overrides)) throw new TypeError('Invalid media settings.');
  const merged = { ...defaults?.[kind], ...overrides };
  if (kind === 'video' && merged.modelId !== 'wan22-a14b' && !Object.hasOwn(overrides, 'wanA14b')) delete merged.wanA14b;
  return merged;
}
