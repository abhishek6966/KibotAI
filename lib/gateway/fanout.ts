export async function* fanout<T>(workers: Array<() => AsyncGenerator<T>>): AsyncGenerator<T> {
  const queue: T[] = [];
  let remaining = workers.length;
  let waiting: (() => void) | null = null;
  const wake = () => {
    const resolve = waiting;
    waiting = null;
    resolve?.();
  };

  for (const worker of workers) {
    void (async () => {
      try {
        for await (const item of worker()) {
          queue.push(item);
          wake();
        }
      } finally {
        remaining -= 1;
        wake();
      }
    })();
  }

  while (remaining > 0 || queue.length > 0) {
    if (queue.length === 0) {
      await new Promise<void>((resolve) => {
        waiting = resolve;
      });
      continue;
    }
    const next = queue.shift();
    if (next !== undefined) yield next;
  }
}

export async function withRetry<T>(fn: () => Promise<T>, attempts = 2) {
  let last: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      last = error;
      const retryable = typeof error === "object" && error !== null && "retryable" in error && Boolean((error as { retryable?: boolean }).retryable);
      if (!retryable || attempt === attempts - 1) throw error;
      await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
    }
  }
  throw last;
}
