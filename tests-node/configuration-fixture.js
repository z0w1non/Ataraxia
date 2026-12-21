import { readFileSync } from 'node:fs';

const configuration = JSON.parse(readFileSync(new URL('../config.json', import.meta.url), 'utf8'));
export function readConfigurationSectionSync(section) {
  if (!Object.hasOwn(configuration, section)) throw new Error('設定区画がありません: ' + section);
  return JSON.stringify(configuration[section]);
}
export async function readConfigurationSection(section) {
  return readConfigurationSectionSync(section);
}
