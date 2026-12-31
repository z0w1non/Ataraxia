export const mediaJobStages = Object.freeze(['preparing', 'checking', 'offloading', 'starting', 'generating', 'saving', 'postprocessing', 'restoring']);

export function validateMediaJobStage(stage) {
  if (!mediaJobStages.includes(stage)) throw new TypeError('Invalid media job stage.');
  return stage;
}
