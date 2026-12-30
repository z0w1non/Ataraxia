import { resolveKoboldCppBuildSelection } from '../domain/koboldcpp-build-selection.js';

export function createKoboldCppBuildSelectionApplication({ readVideoControllerNames, canUseCuda } = {}) {
  if (typeof readVideoControllerNames !== 'function') throw new TypeError('Build selection requires a GPU information port.');
  return Object.freeze({
    async selectBuild(requestedBuild = 'auto') {
      if (requestedBuild !== 'auto') return resolveKoboldCppBuildSelection({ requestedBuild });
      try {
        const names = await readVideoControllerNames();
        const selection = resolveKoboldCppBuildSelection({ requestedBuild, videoControllerNames: names });
        if (selection.build === 'cuda' && canUseCuda && !await canUseCuda()) {
          return Object.freeze({ ...selection, build: 'nocuda', reason: 'cuda_loader_unconfirmed' });
        }
        return selection;
      } catch {
        return resolveKoboldCppBuildSelection({ requestedBuild, detectionSucceeded: false });
      }
    },
  });
}
