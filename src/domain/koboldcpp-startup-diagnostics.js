export const koboldCppStartupStages = Object.freeze(['model_loading', 'backend_initialization', 'server_starting', 'api_ready']);

export function isKoboldCppStartupStage(value) {
  return koboldCppStartupStages.includes(value);
}
