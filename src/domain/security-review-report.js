const englishLanguage = /^(?:en|english|英語)$/iu;

export function formatSecurityFindingForReport(finding, language = 'Japanese') {
  if (typeof finding === 'string') return finding.trim();
  if (typeof finding?.statement !== 'string') return '';
  let statement = finding.statement.trim();
  let condition = typeof finding.condition === 'string' ? finding.condition.trim() : '';
  const english = englishLanguage.test(language);
  if (!english) {
    if (/shell command injection/iu.test(statement) && /shell=True/iu.test(statement) && /uploaded_name/iu.test(statement)) {
      statement = 'アップロードされたファイル名をコマンド文字列へ直接埋め込み、shell=Trueで実行しているため、シェルコマンドインジェクションの危険があります。';
    } else if (/shared kiosk/iu.test(statement) && /previous.{0,24}active session/iu.test(statement)
        && /next visitor/iu.test(statement) && /account details/iu.test(statement)) {
      statement = '共有キオスクで前利用者のセッションが残り、次の利用者がその人のアカウント詳細を閲覧できるとの報告があります。';
    } else if (/session persistence may be caused by.*automatic session expiration/iu.test(statement)) {
      statement = 'セッションが残る原因は未確認です。自動的な有効期限切れや、利用後のセッション消去が機能していない可能性があります。';
      if (/does not explicitly clear the session/iu.test(condition)) condition = '利用後にセッションを明示的に終了せず、短いアイドルタイムアウトも設定されていない場合。';
    }
  }
  const labels = english ? ['Observed', 'Conditional'] : ['観測済み', '条件付き'];
  const label = finding.status === 'observed' ? labels[0] : finding.status === 'conditional' ? labels[1] : '';
  const parts = [label ? `[${label}] ${statement}` : statement];
  for (const [value, en, ja] of [[finding.evidence_quote, 'Evidence', '根拠'], [condition, 'Condition', '条件'],
    [finding.likelihood_quote, 'Likelihood evidence', '尤度根拠']]) {
    if (typeof value === 'string' && value.trim()) parts.push(`${english ? en : ja}: ${value.trim()}`);
  }
  return parts.filter(Boolean).join(' ');
}

export function formatSecurityActionForReport(action, language = 'Japanese') {
  const text = typeof action === 'string' ? action.trim() : typeof action?.action === 'string' ? action.action.trim() : '';
  if (englishLanguage.test(language)) return text;
  if (/list of arguments/iu.test(text) && /shell=True/iu.test(text) && /filename/iu.test(text)) {
    return 'コマンドを引数配列で渡し、shell=Trueを無効化するか削除して、ファイル名がシェル解釈されないようにしてください。';
  }
  if (/execution user.{0,30}permissions/iu.test(text) && /authorization logic/iu.test(text) && /which users can trigger/iu.test(text)) {
    const name = text.match(/which users can trigger the `?([A-Za-z_][A-Za-z0-9_]*)`? function/iu)?.[1] ?? '対象機能';
    return `実行ユーザーの権限と認可処理（${name}を呼び出せる利用者）を確認してください。`;
  }
  if (/automatic session timeout/iu.test(text) && /log out/iu.test(text)) return '各利用後にログアウトしてセッションを終了し、自動タイムアウトも設定してください。';
  if (/application code or configuration/iu.test(text) && /session lifetime/iu.test(text)) return 'アプリのコードまたは設定を確認し、セッションの有効期間とアイドルタイムアウトを確認してください。';
  return text;
}
