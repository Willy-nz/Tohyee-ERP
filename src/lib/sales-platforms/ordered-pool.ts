/** Bound in-flight requests. Drain outstanding calls on failure before returning. */
export async function orderedPool<T,R>(items: T[], width: number, load: (item:T) => Promise<R>): Promise<R[]> {
  if (!Number.isInteger(width) || width < 1) throw new RangeError("Invalid pool size");
  const output: R[] = [];
  let index = 0;
  let stopped = false;
  async function worker() {
    while (!stopped && index < items.length) {
      const current = index++;
      try {
        output[current] = await load(items[current]);
      } catch (error) {
        stopped = true;
        throw error;
      }
    }
  }
  const workers = await Promise.allSettled(Array.from({length: Math.min(width,items.length)},worker));
  for (const result of workers) if (result.status === "rejected") throw result.reason;
  return output;
}
