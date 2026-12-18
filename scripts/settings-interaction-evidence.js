// 設定初期化と保存失敗の代表操作だけを検証する。
export function assessSettingsInteractionEvidence(records) {
  const fields = ['cancelled', 'failureVerified', 'settingsSaveFailureVerified', 'defaultsPersisted',
    'defaultsDisplayed', 'coreRestored', 'localizedVerified'];
  const valid = Array.isArray(records) && records.length === 2
    && ['ja', 'en'].every((locale) => records.filter((record) => record?.locale === locale
      && fields.every((field) => record[field] === true)).length === 1);
  return { valid, scope: '設定初期化と保存失敗の代表操作。全設定操作の適合は未判定。' };
}
