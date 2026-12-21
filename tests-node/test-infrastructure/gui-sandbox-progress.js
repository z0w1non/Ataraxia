export function createSandboxTestProgress({ normalize, write, now = () => Date.now() }) {
  const active = new Set();
  let completed = 0;
  let lastWrite = -Infinity;
  return ({ type, data }) => {
    const file = normalize(data?.file);
    if (typeof file !== 'string' || !file.endsWith('.test.js')) return;
    if (type === 'test:dequeue') active.add(file);
    else if (type === 'test:summary') { active.delete(file); completed++; }
    else return;
    const current = now();
    if (current - lastWrite >= 1000 || (type === 'test:summary' && !active.size)) {
      try { write({ completed, active: [...active].sort().slice(0, 8) }); } catch { /* 診断欠測時も検証を継続する。 */ }
      lastWrite = current;
    }
  };
}
