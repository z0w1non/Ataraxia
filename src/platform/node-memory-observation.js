import { freemem, totalmem, availableParallelism } from 'node:os';

export function observeLocalMemory() {
  return { ram: { free_bytes: freemem(), total_bytes: totalmem() }, cpu: { available_threads: availableParallelism() }, gpus: [] };
}
