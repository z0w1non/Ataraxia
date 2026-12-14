import { lstat, readdir } from 'node:fs/promises';
import path from 'node:path';

const suiteIdPattern = /^[a-z][a-z0-9-]{0,63}$/u;

function validateCatalog(catalog) {
  if (!catalog || catalog.schema_version !== 1 || !Array.isArray(catalog.suites) || catalog.suites.length < 2) {
    throw new TypeError('Node test suite catalog is invalid.');
  }
  const ids = new Set();
  const suites = catalog.suites.map((suite) => {
    if (!suite || typeof suite.id !== 'string' || !suiteIdPattern.test(suite.id) || ids.has(suite.id)
        || !Array.isArray(suite.roots) || suite.roots.length === 0) {
      throw new TypeError('Node test suite catalog contains an invalid or duplicate suite.');
    }
    ids.add(suite.id);
    const validateRoot = (root) => {
      if (typeof root !== 'string' || root.length === 0 || root.startsWith('/') || root.includes('\\')
          || /[:<>"|?*\u0000-\u001f]/u.test(root)
          || root !== '.' && root.split('/').some((segment) => !segment || segment === '.' || segment === '..')) {
        throw new TypeError('Node test suite catalog contains an unsafe root path.');
      }
      return root;
    };
    const roots = suite.roots.map(validateRoot);
    const excludedRoots = suite.excluded_roots === undefined ? []
      : Array.isArray(suite.excluded_roots) ? suite.excluded_roots.map(validateRoot) : null;
    const sourceRoots = suite.source_roots === undefined ? []
      : Array.isArray(suite.source_roots) ? suite.source_roots.map(validateRoot) : null;
    if (excludedRoots === null) throw new TypeError('Node test suite exclusions are invalid.');
    if (sourceRoots === null) throw new TypeError('Node test source paths are invalid.');
    if (new Set(roots).size !== roots.length) throw new TypeError('Node test suite catalog contains a duplicate root.');
    if (new Set(excludedRoots).size !== excludedRoots.length) throw new TypeError('Node test suite catalog contains a duplicate exclusion.');
    const nonTestRoots = suite.non_test_roots === undefined ? []
      : Array.isArray(suite.non_test_roots) ? suite.non_test_roots.map(validateRoot) : null;
    if (nonTestRoots === null) throw new TypeError('Node non-test paths are invalid.');
    const sourceTests = suite.source_tests === undefined ? [] : Array.isArray(suite.source_tests)
      ? suite.source_tests.map((mapping) => {
        if (!mapping || typeof mapping.path !== 'string' || !Array.isArray(mapping.tests) || mapping.tests.length === 0) {
          throw new TypeError('Node source-to-test mapping is invalid.');
        }
        return { path: validateRoot(mapping.path), tests: mapping.tests.map((file) => {
          if (typeof file !== 'string' || !file.endsWith('.test.js')) throw new TypeError('Mapped test file is invalid.');
          return validateRoot(file);
        }) };
      }) : null;
    if (sourceTests === null) throw new TypeError('Node source-to-test mappings are invalid.');
    const sourceTestRoots = suite.source_test_roots === undefined ? [] : Array.isArray(suite.source_test_roots)
      ? suite.source_test_roots.map((mapping) => {
        if (!mapping || typeof mapping.source !== 'string' || typeof mapping.tests !== 'string') {
          throw new TypeError('Node source-to-test root mapping is invalid.');
        }
        return { source: validateRoot(mapping.source), tests: validateRoot(mapping.tests) };
      }) : null;
    if (sourceTestRoots === null) throw new TypeError('Node source-to-test root mappings are invalid.');
    return { id: suite.id, roots, excludedRoots, sourceRoots, nonTestRoots, sourceTests, sourceTestRoots };
  });
  const allSuites = suites.filter((suite) => suite.id === 'all');
  if (allSuites.length !== 1 || allSuites[0].roots.length !== 1 || allSuites[0].roots[0] !== '.'
      || allSuites[0].excludedRoots.length !== 0) {
    throw new TypeError("Node test suite catalog must have one 'all' suite rooted at '.'.");
  }
  return suites;
}

function matchesRoot(file, root) {
  return root === '.' || file === root || file.startsWith(`${root}/`);
}

function matchesSuite(file, suite) {
  return suite.roots.some((root) => matchesRoot(file, root))
    && !suite.excludedRoots.some((root) => matchesRoot(file, root));
}

export function selectNodeTestFiles({ catalog, testFiles, suiteId = 'all' } = {}) {
  const suites = validateCatalog(catalog);
  if (!Array.isArray(testFiles) || testFiles.length === 0) throw new TypeError('Node test file inventory is empty.');
  const normalized = testFiles.map((file) => {
    if (typeof file !== 'string' || file.startsWith('/') || file.includes('\\')
        || /[:<>"|?*\u0000-\u001f]/u.test(file)
        || file.split('/').some((segment) => !segment || segment === '.' || segment === '..')
        || !file.endsWith('.test.js')) {
      throw new TypeError('Node test file inventory contains an unsafe path or non-test file.');
    }
    return file;
  });
  if (new Set(normalized).size !== normalized.length) throw new TypeError('Node test file inventory contains duplicates.');
  for (const file of normalized) {
    const owners = suites.filter((suite) => suite.id !== 'all' && matchesSuite(file, suite));
    if (owners.length === 0) throw new TypeError(`Node test file is unassigned: ${file}`);
    if (owners.length > 1) throw new TypeError(`Node test file belongs to multiple suites: ${file}`);
  }
  const selected = suites.find((suite) => suite.id === suiteId);
  if (!selected) throw new TypeError(`Unknown suite: ${suiteId}`);
  return normalized.filter((file) => matchesSuite(file, selected)).sort();
}

export function selectNodeTestSuitesForChangedPaths({ catalog, repositoryRoot, changedPaths } = {}) {
  const suites = validateCatalog(catalog).filter((suite) => suite.id !== 'all');
  const root = path.resolve(repositoryRoot);
  const rootPrefix = `${root}${path.sep}`;
  const selected = new Set();
  for (const candidate of changedPaths ?? []) {
    if (typeof candidate !== 'string' || !candidate.trim()) throw new TypeError('Changed path is invalid.');
    const fullPath = path.resolve(root, candidate);
    if (fullPath !== root && !fullPath.startsWith(rootPrefix)) throw new TypeError(`Unsafe changed path: ${candidate}`);
    const relative = path.relative(root, fullPath).split(path.sep).join('/');
    if (suites.some((suite) => suite.nonTestRoots.some((ignored) => relative === ignored || relative.startsWith(`${ignored}/`)))) continue;
    const testRelative = relative.startsWith('tests-node/') ? relative.slice('tests-node/'.length) : null;
    let matched = false;
    if (testRelative?.endsWith('.test.js')) {
      for (const suite of suites) if (matchesSuite(testRelative, suite)) { selected.add(suite.id); matched = true; }
    }
    for (const suite of suites) {
      const directlyMapped = suite.sourceTests.some((mapping) => relative === mapping.path
        || relative.startsWith(`${mapping.path}/`) || mapping.path.startsWith(`${relative}/`));
      const rootMapped = suite.sourceTestRoots.some((mapping) => relative === mapping.source
        || relative.startsWith(`${mapping.source}/`) || mapping.source.startsWith(`${relative}/`));
      if (directlyMapped || rootMapped) { selected.add(suite.id); matched = true; }
      if ((suite.sourceRoots ?? []).some((source) => relative === source || relative.startsWith(`${source}/`)
          || source.startsWith(`${relative}/`))) { selected.add(suite.id); matched = true; }
    }
    if (!matched) throw new TypeError(`No suite maps changed path: ${candidate}`);
  }
  return [...selected].sort();
}

export function selectNodeTestFilesForChangedPaths({ catalog, testFiles, repositoryRoot, changedPaths } = {}) {
  const suites = validateCatalog(catalog).filter((suite) => suite.id !== 'all');
  const inventory = new Set(testFiles ?? []);
  const root = path.resolve(repositoryRoot);
  const rootPrefix = `${root}${path.sep}`;
  const selectedFiles = new Set();
  const broadSuites = new Set();
  const broadTestRoots = new Map();
  for (const candidate of changedPaths ?? []) {
    if (typeof candidate !== 'string' || !candidate.trim()) throw new TypeError('Changed path is invalid.');
    const fullPath = path.resolve(root, candidate);
    if (fullPath !== root && !fullPath.startsWith(rootPrefix)) throw new TypeError(`Unsafe changed path: ${candidate}`);
    const relative = path.relative(root, fullPath).split(path.sep).join('/');
    if (suites.some((suite) => suite.nonTestRoots.some((ignored) => relative === ignored || relative.startsWith(`${ignored}/`)))) continue;
    const testRelative = relative.startsWith('tests-node/') ? relative.slice('tests-node/'.length) : null;
    let matched = false;
    if (testRelative?.endsWith('.test.js')) {
      if (inventory.has(testRelative)) selectedFiles.add(testRelative);
      else {
        const owners = suites.filter((suite) => matchesSuite(testRelative, suite));
        if (owners.length === 0) throw new TypeError(`Deleted test file has no owning suite: ${testRelative}`);
        if (owners.length > 1) throw new TypeError(`Deleted test file belongs to multiple suites: ${testRelative}`);
        broadSuites.add(owners[0].id);
      }
      matched = true;
    }
    for (const suite of suites) {
      for (const mapping of suite.sourceTestRoots) {
        if (relative === mapping.source || relative.startsWith(`${mapping.source}/`) || mapping.source.startsWith(`${relative}/`)) {
          const sourceRelative = relative === mapping.source ? '' : relative.startsWith(`${mapping.source}/`)
            ? relative.slice(mapping.source.length + 1) : '';
          const mappedTestPath = sourceRelative ? `${mapping.tests}/${sourceRelative.replace(/\.js$/u, '.test.js')}` : null;
          if (mappedTestPath && inventory.has(mappedTestPath)) selectedFiles.add(mappedTestPath);
          else if (!sourceRelative || !relative.endsWith('.js')) {
            const testRoot = sourceRelative ? `${mapping.tests}/${sourceRelative}` : mapping.tests;
            broadTestRoots.set(`${suite.id}\u0000${testRoot}`, { suite, testRoot });
          }
          else if (!suites.some((owner) => owner.sourceTests.some((entry) => entry.path === relative))) {
            throw new TypeError(`No test file maps source path: ${candidate}`);
          }
          matched = true;
        }
      }
      for (const mapping of suite.sourceTests) {
        if (relative === mapping.path || relative.startsWith(`${mapping.path}/`) || mapping.path.startsWith(`${relative}/`)) {
          for (const file of mapping.tests) {
            if (!inventory.has(file) || !matchesSuite(file, suite)) throw new TypeError(`Mapped test file is invalid for suite ${suite.id}: ${file}`);
            selectedFiles.add(file);
          }
          matched = true;
        }
      }
      if (suite.sourceRoots.some((source) => relative === source || relative.startsWith(`${source}/`)
          || source.startsWith(`${relative}/`))) { broadSuites.add(suite.id); matched = true; }
    }
    if (!matched) throw new TypeError(`No suite maps changed path: ${candidate}`);
  }
  for (const suite of suites) if (broadSuites.has(suite.id)) {
    for (const file of inventory) if (matchesSuite(file, suite)) selectedFiles.add(file);
  }
  for (const { suite, testRoot } of broadTestRoots.values()) {
    for (const file of inventory) if (matchesRoot(file, testRoot) && matchesSuite(file, suite)) selectedFiles.add(file);
  }
  return [...selectedFiles].sort();
}

export function parseNodeTestSuiteArguments(args = []) {
  if (!Array.isArray(args) || args.some((argument) => typeof argument !== 'string')) {
    throw new TypeError('Node test suite arguments are invalid.');
  }
  if (args.length === 1 && !args[0].startsWith('-')) return args[0];
  let suiteId = 'all';
  let found = false;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    let value;
    if (argument === '--suite') value = args[++index];
    else if (argument.startsWith('--suite=')) value = argument.slice('--suite='.length);
    else throw new TypeError(`Unsupported Node test runner argument: ${argument}`);
    if (found || typeof value !== 'string' || value.length === 0 || value.startsWith('--')) {
      throw new TypeError('Node test runner requires exactly one non-empty --suite value.');
    }
    suiteId = value;
    found = true;
  }
  return suiteId;
}

export function parseNodeTestArguments(args = []) {
  if (!Array.isArray(args) || args.some((argument) => typeof argument !== 'string')) throw new TypeError('Test runner arguments are invalid.');
  const changedPaths = [];
  const suiteArgs = [];
  let executionPartition = 'regular';
  let partitionExplicit = false;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--partition') {
      const value = args[++index];
      if (!value || value.startsWith('--') || partitionExplicit || !['regular', 'links'].includes(value)) {
        throw new TypeError('Node test runner requires exactly one supported --partition value: regular or links.');
      }
      executionPartition = value;
      partitionExplicit = true;
    } else if (argument.startsWith('--partition=')) {
      const value = argument.slice('--partition='.length);
      if (!value || partitionExplicit || !['regular', 'links'].includes(value)) {
        throw new TypeError('Node test runner requires exactly one supported --partition value: regular or links.');
      }
      executionPartition = value;
      partitionExplicit = true;
    } else if (argument === '--changed-path') {
      const value = args[++index];
      if (!value || value.startsWith('--')) throw new TypeError('--changed-path requires a path.');
      changedPaths.push(value);
    } else if (argument.startsWith('--changed-path=')) {
      const value = argument.slice('--changed-path='.length);
      if (!value) throw new TypeError('--changed-path requires a path.');
      changedPaths.push(value);
    } else if (argument.startsWith('changed-path=')) {
      const value = argument.slice('changed-path='.length);
      if (!value) throw new TypeError('changed-path= requires a path.');
      changedPaths.push(value);
    } else suiteArgs.push(argument);
  }
  if (changedPaths.length && suiteArgs.length) throw new TypeError('--changed-path cannot be combined with a suite selector.');
  return { suiteId: parseNodeTestSuiteArguments(suiteArgs), changedPaths, suiteExplicit: suiteArgs.length > 0,
    executionPartition, partitionExplicit };
}

export async function discoverNodeTestFiles(testRoot) {
  const rootInfo = await lstat(testRoot);
  if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()) throw new TypeError('Node test root must be a real directory.');
  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = [];
    for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
      const entryPath = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new TypeError(`Node test discovery refuses a linked entry: ${entryPath}`);
      if (entry.isDirectory()) files.push(...await visit(entryPath));
      else if (entry.isFile() && entry.name.endsWith('.test.js')) {
        files.push(path.relative(testRoot, entryPath).split(path.sep).join('/'));
      }
    }
    return files;
  }
  return visit(testRoot);
}
