export function assertRoleDefinition(role) {
  const objectSchema = (schema) => schema !== null && typeof schema === 'object'
    && !Array.isArray(schema) && schema.type === 'object'
    && schema.properties !== null && typeof schema.properties === 'object' && !Array.isArray(schema.properties);
  if (!role || typeof role !== 'object' || typeof role.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/u.test(role.id)
    || typeof role.purpose !== 'string' || !role.purpose.trim()
    || !objectSchema(role.input_schema) || !objectSchema(role.output_schema)
    || role.output_schema.properties.result?.type !== 'string'
    || !Array.isArray(role.output_schema.required) || !role.output_schema.required.includes('result')) {
    throw new TypeError('A valid role definition with input and output schemas is required.');
  }
}
