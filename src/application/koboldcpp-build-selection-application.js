import { resolveKoboldCppBuildSelection } from '../domain/koboldcpp-build-selection.js';

export function createKoboldCppBuildSelectionApplication({ readVideoControllerNames } = {}) {
  if (typeof readVideoControllerNames !== 'function') throw new TypeError('Build selection requires a GPU information port.');
  return Object.freeze({
    async selectBuild(requestedBuild = 'auto') {
      if (requestedBuild !== 'auto') return resolveKoboldCppBuildSelection({ requestedBuild });
      try {
        const names = await readVideoControllerNames();
        return resolveKoboldCppBuildSelection({ requestedBuild, videoControllerNames: names });
      } catch {
        return resolveKoboldCppBuildSelection({ requestedBuild, detectionSucceeded: false });
      }
    },
  });
}
