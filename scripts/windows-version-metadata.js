import { NtExecutable, NtExecutableResource, Resource } from 'resedit';

// Packager は空文字を無視するため、配布実行ファイルの会社名を明示的に空欄にする。
export function clearWindowsCompanyName(bytes) {
  const executable = NtExecutable.from(bytes);
  const resources = NtExecutableResource.from(executable);
  const versions = Resource.VersionInfo.fromEntries(resources.entries);
  if (versions.length !== 1) throw new Error('Windows version resource is missing or ambiguous.');
  const languages = versions[0].getAllLanguagesForStringValues();
  if (!languages.length) throw new Error('Windows version strings are missing.');
  for (const language of languages) versions[0].setStringValues(language, { CompanyName: '' });
  versions[0].outputToResourceEntries(resources.entries);
  resources.outputResource(executable);
  return Buffer.from(executable.generate());
}
