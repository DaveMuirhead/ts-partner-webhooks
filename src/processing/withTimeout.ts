import { TransientError } from "./errors";

export async function withTimeout<T>(
  ms: number,
  fn: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  try {
    return await fn(ac.signal);
  } catch (error) {
    if (ac.signal.aborted) {
      throw new TransientError("timed out after ${ms} ms", { cause: error });
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
