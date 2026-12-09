const supportedBuilds = new Set(['auto', 'cuda', 'nocuda', 'oldpc']);
const cudaDeviceName = /NVIDIA|GeForce|Quadro|Tesla/iu;

export function resolveKoboldCppBuildSelection({ requestedBuild, videoControllerNames = [], detectionSucceeded = true } = {}) {
  if (typeof requestedBuild !== 'string' || !supportedBuilds.has(requestedBuild)) {
    throw new TypeError('KoboldCpp build must be auto, cuda, nocuda, or oldpc.');
  }
  if (typeof detectionSucceeded !== 'boolean' || !Array.isArray(videoControllerNames)
      || videoControllerNames.some((name) => typeof name !== 'string')) throw new TypeError('GPU selection input is invalid.');
  const explicit = requestedBuild !== 'auto';
  const names = explicit || !detectionSucceeded ? [] : videoControllerNames.map((name) => name.trim()).filter(Boolean);
  if (explicit) detectionSucceeded = true;
  const build = requestedBuild === 'auto'
    ? (names.some((name) => cudaDeviceName.test(name)) ? 'cuda' : 'nocuda')
    : requestedBuild;
  return Object.freeze({ requested_build: requestedBuild, build,
    video_controller_names: Object.freeze([...names]), detection_succeeded: detectionSucceeded });
}
