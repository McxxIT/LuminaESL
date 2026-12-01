/**
 * Run promise-returning tasks with a bounded number of in-flight calls.
 *
 * The postgres.js pool used by `plugins/db.ts` deadlocks when more queries are
 * issued at once than its `max` connections (10): the extra queries wait for a
 * connection that is never handed back. That is invisible for small `Promise.all`
 * blocks but hangs any route that fans out wider than the pool. Bounding the fan-out
 * here keeps a route from ever queueing past the pool.
 *
 * Results keep the input order, so callers can destructure a tuple.
 */
export async function runLimited<
  T extends readonly (() => Promise<unknown>)[],
>(
  tasks: T,
  limit: number,
): Promise<{ [K in keyof T]: Awaited<ReturnType<T[K]>> }> {
  const results = new Array<unknown>(tasks.length);
  const workers = Math.max(1, Math.min(limit, tasks.length));
  let cursor = 0;

  const worker = async () => {
    while (cursor < tasks.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await tasks[index]!();
    }
  };

  await Promise.all(Array.from({ length: workers }, worker));

  return results as { [K in keyof T]: Awaited<ReturnType<T[K]>> };
}
