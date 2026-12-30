// 作業ロールの選択と用途の解釈が矛盾する場合の候補を比較する。
export function retainSelectedWorkMode(value) {
  const modes = value?.interpretation?.modes;
  if (!Array.isArray(modes) || !modes.length || modes.includes('work')
      || !Array.isArray(value?.workflow?.roles) || !value.workflow.roles.length
      || !Array.isArray(value.clarification_questions) || value.clarification_questions.length) return value;
  return { ...value, interpretation: { ...value.interpretation, modes: [...modes, 'work'] } };
}
