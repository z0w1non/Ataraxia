export function summarizeTestFileTimings(events) {
  const files = new Map();
  for (const { type, data } of events) {
    if (type !== 'test:summary' || typeof data?.file !== 'string' || !Number.isFinite(data.duration_ms)) continue;
    files.set(data.file, { file: data.file, elapsed_ms: Math.round(data.duration_ms), passed: data.success === true });
  }
  return [...files.values()].sort((left, right) => right.elapsed_ms - left.elapsed_ms || left.file.localeCompare(right.file));
}

export default async function* report(source) {
  const summaries = [];
  for await (const event of source) {
    if (event.type === 'test:summary' && event.data?.file) summaries.push(event);
    if (event.type === 'test:fail') yield `TEST_PROFILE_FAILURE:${JSON.stringify({
      file: event.data?.file, name: event.data?.name,
    })}\n`;
  }
  yield `TEST_FILE_TIMINGS:${JSON.stringify(summarizeTestFileTimings(summaries))}\n`;
}
