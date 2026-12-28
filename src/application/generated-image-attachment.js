export function createGeneratedImageAttachment({ getExecutionData, resolveWorkspace, readImage, storeImage, getLimits } = {}) {
  if (![getExecutionData, resolveWorkspace, readImage, storeImage, getLimits].every(port => typeof port === 'function')) {
    throw new TypeError('生成画像の添付ポートが不足しています。');
  }
  return async function attach({ projectName, sessionId, imageId } = {}) {
    if (typeof projectName !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(projectName)
        || typeof sessionId !== 'string' || !/^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(sessionId)
        || typeof imageId !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(imageId)) {
      throw new TypeError('生成画像の添付先が不正です。');
    }
    const { task } = await getExecutionData(projectName, sessionId);
    const workspaceRoot = await resolveWorkspace({ projectName, sessionId, task });
    const { bytes } = await readImage(imageId);
    const { maxMediaBytes } = getLimits();
    return storeImage({ workspaceRoot, imageId, bytes, maxMediaBytes });
  };
}
