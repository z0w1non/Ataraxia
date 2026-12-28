export const mediaJobStages = Object.freeze(['preparing', 'checking', 'starting', 'generating', 'saving', 'postprocessing']);

export function validateMediaJobStage(stage) {
  if (!mediaJobStages.includes(stage)) throw new TypeError('Invalid media job stage.');
  return stage;
}
