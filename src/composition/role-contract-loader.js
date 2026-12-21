export function getRoleContracts(configuration) {
  const contracts = configuration?.role_contracts;
  if (!contracts || typeof contracts !== 'object' || !contracts.schemas || !contracts.generic_agent) {
    throw new TypeError('設定にロール契約がありません。');
  }
  return contracts;
}
