// ロールごとに依頼の根拠と固有の貢献を生成する候補。
export function groundCoreRoleSchema(schema) {
  const next = structuredClone(schema);
  const item = next?.properties?.workflow?.properties?.roles?.items;
  if (!item?.properties?.role || !Array.isArray(item.required)) throw new TypeError('Core role schema required.');
  item.properties.source_quote = { type: 'string', minLength: 1, maxLength: 160 };
  item.properties.contribution = { type: 'string', minLength: 1, maxLength: 160 };
  item.required = [...new Set([...item.required, 'source_quote', 'contribution'])];
  return next;
}

export function readGroundedCoreRoles(value, sources) {
  if (!Array.isArray(value?.workflow?.roles) || !Array.isArray(sources)) throw new TypeError('Core roles and sources required.');
  const trace = value.workflow.roles.map(({ role, source_quote, contribution }) => ({ role,
    grounded: typeof source_quote === 'string' && Boolean(source_quote.trim())
      && sources.some(source => typeof source === 'string' && source.includes(source_quote)),
    contribution: typeof contribution === 'string' && Boolean(contribution.trim()) }));
  const roles = value.workflow.roles.filter((_, index) => trace[index].grounded && trace[index].contribution)
    .map(({ role }) => ({ role }));
  return { value: { ...value, workflow: { ...value.workflow, roles } }, trace };
}
