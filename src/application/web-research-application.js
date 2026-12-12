import { createSearxngSearchUrl, extractWebPageHtml, normalizeSearxngResults,
  validatePublicHttpsPageUrl, validateWebSearchEndpoint } from '../domain/web-research.js';
import { utf8ByteLength } from '../domain/utf8-byte-length.js';

const maximumResponseBytes = 1_048_576;

function invalid(message, code = 'WEB_RESEARCH_INVALID') {
  return Object.assign(new TypeError(message), { code });
}

function contentType(value) { return typeof value === 'string' ? value.split(';', 1)[0].trim().toLowerCase() : ''; }

export function createWebResearchApplication({ getSettings, saveSettings, searchJson, readPage } = {}) {
  if (typeof getSettings !== 'function' || typeof saveSettings !== 'function' || typeof searchJson !== 'function' || typeof readPage !== 'function') {
    throw new TypeError('Web research application requires settings, persistence, search, and page reader ports');
  }

  async function readSettings() {
    const settings = await getSettings();
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)
        || typeof settings.enabled !== 'boolean') throw invalid('Web search settings are invalid');
    const maximumResults = settings.maximum_results ?? 5;
    if (!Number.isInteger(maximumResults) || maximumResults < 1 || maximumResults > 10) throw invalid('Web search result limit is invalid');
    return { enabled: settings.enabled,
      endpoint: settings.enabled ? validateWebSearchEndpoint(settings.endpoint) : '', maximumResults };
  }

  async function updateSettings(candidate) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)
        || typeof candidate.enabled !== 'boolean') throw invalid('Web search settings are invalid');
    const endpoint = candidate.enabled ? validateWebSearchEndpoint(candidate.endpoint) :
      (typeof candidate.endpoint === 'string' && candidate.endpoint.length <= 2048 ? candidate.endpoint.trim() : '');
    const maximumResults = candidate.maximum_results;
    if (!Number.isInteger(maximumResults) || maximumResults < 1 || maximumResults > 10) throw invalid('Web search result limit is invalid');
    const settings = { enabled: candidate.enabled, endpoint, maximum_results: maximumResults };
    await saveSettings(settings);
    return settings;
  }

  async function search(query) {
    const settings = await readSettings();
    if (!settings.enabled) throw invalid('Web search is disabled in the user configuration', 'WEB_SEARCH_DISABLED');
    const url = createSearxngSearchUrl(settings.endpoint, query, settings.maximumResults);
    const response = await searchJson(url, { timeoutMs: 12_000, maxResponseBytes: maximumResponseBytes });
    if (!response || response.status !== 200 || contentType(response.contentType) !== 'application/json'
        || typeof response.body !== 'string' || utf8ByteLength(response.body) > maximumResponseBytes) {
      throw invalid('SearXNG response is invalid or exceeds its configured limit', 'WEB_SEARCH_RESPONSE_INVALID');
    }
    let payload;
    try { payload = JSON.parse(response.body); } catch { throw invalid('SearXNG response is not valid JSON', 'WEB_SEARCH_RESPONSE_INVALID'); }
    return normalizeSearxngResults(payload, settings.maximumResults);
  }

  async function readSelectedPage(selectedUrl) {
    const url = validatePublicHttpsPageUrl(selectedUrl);
    const response = await readPage(url, { timeoutMs: 12_000, maxResponseBytes: maximumResponseBytes });
    if (!response || !Number.isInteger(response.status) || response.status < 200 || response.status >= 300
        || !['text/html', 'application/xhtml+xml'].includes(contentType(response.contentType))
        || typeof response.finalUrl !== 'string' || response.finalUrl !== url
        || typeof response.body !== 'string' || utf8ByteLength(response.body) > maximumResponseBytes) {
      throw invalid('Webpage response is invalid, redirected, or exceeds its configured limit', 'WEB_PAGE_RESPONSE_INVALID');
    }
    const extracted = extractWebPageHtml(response.body, 20_000);
    return { ...extracted, url };
  }

  return Object.freeze({ getSettings: readSettings, updateSettings, search, readPage: readSelectedPage });
}
