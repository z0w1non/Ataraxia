export const UI_DESIGN_RULES = Object.freeze(['layout', 'theme', 'controls', 'accessibility', 'interaction']);
export const UI_AUDIT_SURFACES = Object.freeze(['projects', 'conversation', 'settings', 'dialogs', 'menus']);
export const UI_RULE_OBSERVATIONS = Object.freeze({
  layout: Object.freeze(['通常幅', '狭幅', '拡大']),
  theme: Object.freeze(['ライト', 'ダーク'].flatMap((theme) =>
    ['通常', 'ホバー', '選択', '無効', '押下'].map((state) => theme + '/' + state))),
  controls: Object.freeze(['共有外観', '操作状態', '例外']),
  accessibility: Object.freeze(['名前', 'キーボード移動', 'フォーカス復帰']),
  interaction: Object.freeze(['正常', '取消', '失敗', '再表示']),
});
