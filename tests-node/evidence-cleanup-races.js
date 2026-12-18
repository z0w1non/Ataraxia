export async function ifEvidencePresent(operation) {
  try { return await operation(); }
  catch (error) {
    if (error?.code === 'ENOENT') return undefined;
    throw error;
  }
}
