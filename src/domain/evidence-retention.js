const generatedEvidencePatterns = [
  /^electron-gui-smoke-.+\.json$/u,
  /^electron-runtime-smoke-.+\.json$/u,
  /^executor-process-smoke-.+\.json$/u,
  /^koboldcpp-process-smoke-.+\.json$/u,
  /^command-runner-smoke-.+\.json$/u,
  /^mcp-stdio-smoke-.+\.json$/u,
  /^mcp-(?:http|oauth)-loopback-smoke-.+\.json$/u,
  /^web-research-loopback-smoke-.+\.json$/u,
  /^audio-transcription-loopback-.+\.json$/u,
  /^prompt-autocomplete-loopback-.+\.json$/u,
  /^workspace-embedding-loopback-.+\.json$/u,
  /^node-test-.+\.txt$/u,
  /^electron-layout-[0-9a-f]{32}-[a-z0-9-]+\.png$/u,
  /^electron-layout-[0-9a-f]{32}-[a-z0-9-]+\.png\.owner$/u,
];

export function isOwnedLayoutEvidencePair(imageName, ownerName, ownerContents) {
  const match = typeof imageName === 'string'
    ? /^electron-layout-([0-9a-f]{32})-[a-z0-9-]+\.png$/u.exec(imageName) : null;
  return Boolean(match && ownerName === `${imageName}.owner`
    && typeof ownerContents === 'string' && ownerContents.trim() === match[1]);
}

export function planEvidenceRetention({ files, referencedNames, explicitlyRetainedNames = new Set() } = {}) {
  if (!Array.isArray(files) || !(referencedNames instanceof Set) || !(explicitlyRetainedNames instanceof Set)) {
    throw new TypeError('Evidence retention planning requires file entries and name sets.');
  }
  const removable = [];
  const retainedReferenced = [];
  const retainedExplicit = [];
  const retainedUnclassified = [];
  for (const entry of files) {
    if (!entry || typeof entry.name !== 'string' || !entry.name || entry.name !== entry.name.split(/[\\/]/u).at(-1)
        || entry.isFile !== true || entry.isSymbolicLink === true) continue;
    const { name } = entry;
    if (explicitlyRetainedNames.has(name)) retainedExplicit.push(name);
    else if (referencedNames.has(name)) retainedReferenced.push(name);
    else if (generatedEvidencePatterns.some((pattern) => pattern.test(name))) removable.push(name);
    else retainedUnclassified.push(name);
  }
  for (const names of [removable, retainedReferenced, retainedExplicit, retainedUnclassified]) names.sort();
  return { removable, retainedReferenced, retainedExplicit, retainedUnclassified };
}
