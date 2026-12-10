import vm from 'node:vm';

const pattern = /^\/(?<source>(?:\\.|[^/])*)\/(?<flags>[a-z]*)$/u;
const matcherScript = new vm.Script('new RegExp(source, flags).test(input)');

export function createNodeBoundedRegexMatcher({ timeoutMs = 5 } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 50) {
    throw new RangeError('Bounded regex timeout must be from 1 to 50 milliseconds.');
  }
  return function testBoundedRegex(value, input) {
    if (typeof value !== 'string' || typeof input !== 'string') throw new TypeError('Bounded regex inputs must be strings.');
    const parsed = pattern.exec(value);
    if (!parsed || !parsed.groups.source || parsed.groups.source.length > 256
        || [...parsed.groups.flags].some((flag, index, all) => !'ims'.includes(flag) || all.indexOf(flag) !== index)) {
      throw Object.assign(new TypeError('Bounded regex pattern or flags are invalid.'), { code: 'KNOWLEDGE_NOTE_REGEX_INVALID' });
    }
    try {
      return matcherScript.runInNewContext({
        source: parsed.groups.source,
        flags: `${parsed.groups.flags}u`,
        input,
      }, { timeout: timeoutMs });
    } catch (error) {
      if (error?.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') {
        throw Object.assign(new Error('Knowledge note regex matching exceeded its time limit.'), { code: 'KNOWLEDGE_REGEX_TIMEOUT' });
      }
      throw Object.assign(new TypeError('Knowledge note regular expression is invalid.'), { code: 'KNOWLEDGE_NOTE_REGEX_INVALID' });
    }
  };
}
