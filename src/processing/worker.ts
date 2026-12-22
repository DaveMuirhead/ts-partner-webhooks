import type { EventStore } from "../storage/eventStore";
import { errorMessage } from "../utils/errors";
import type { Logger } from "../utils/logger";
import { PermanentError, TransientError } from "./errors";
import { processEvent, type ScoreFn } from "./processEvent";

export type WorkerOptions = {
  logger: Logger;
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  random?: () => number;
  score?: ScoreFn;
};

export const createWorker = (store: EventStore, options: WorkerOptions) => {
  const random = options.random ?? Math.random;
  const queue: string[] = [];
  const deadLetters: string[] = [];
  const pendingTimers = new Set<ReturnType<typeof setTimeout>>();
  let running = true;
  let busy = false;
  let current: Promise<void> | undefined;

  const enqueue = (eventId: string): void => {
    if (!running) return;
    queue.push(eventId);
    if (!busy) {
      current = drain().catch((err) =>
        options.logger.error({ err }, "worker loop failed"),
      );
    }
  };

  const stop = async (): Promise<void> => {
    running = false;
    await current;
    for (const timer of pendingTimers) clearTimeout(timer);
    pendingTimers.clear();
  };

  const drain = async (): Promise<void> => {
    busy = true;
    while (running && queue.length > 0) {
      const eventId = queue.shift()!;
      await processOne(eventId);
    }
    busy = false;
  };

  const processOne = async (eventId: string): Promise<void> => {
    // load
    const storedEvent = await store.get(eventId);
    if (storedEvent === undefined) {
      options.logger.warn(
        { eventId },
        "enqueued event not found in store; skipping",
      );
      return;
    }

    const attempt = storedEvent.attempts + 1;
    await store.update(eventId, {
      status: "processing",
      attempts: attempt,
    });

    try {
      const outcomes = await processEvent(
        storedEvent.partnerEvent,
        options.score,
      );
      await store.update(eventId, { status: "done", outcomes: outcomes });
      options.logger.info({ eventId, outcomes }, "event processed");
    } catch (err) {
      // TODO: branch untested now that assessAnimal converts
      // PermanentError to sent_to_review outcome
      if (err instanceof PermanentError) {
        deadLetters.push(eventId);
        await store.update(eventId, {
          status: "failed",
          lastError: errorMessage(err),
        });
        options.logger.error({ eventId, err }, "permanent processing error");
      } else if (err instanceof TransientError) {
        if (attempt >= options.maxAttempts) {
          deadLetters.push(eventId);
          await store.update(eventId, {
            status: "failed",
            lastError: errorMessage(err),
          });
          options.logger.error({ eventId, err }, "max attempts reached");
        } else {
          await store.update(eventId, {
            status: "retrying",
            lastError: errorMessage(err),
          });
          const delayMs =
            random() *
            Math.min(
              options.maxDelayMs,
              options.baseDelayMs * 2 ** (attempt - 1),
            );
          scheduleRetry(eventId, delayMs);
        }
      } else {
        deadLetters.push(eventId);
        await store.update(eventId, {
          status: "failed",
          lastError: errorMessage(err),
        });
        options.logger.error({ eventId, err }, "unexpected processing error");
      }
    }
  };

  const scheduleRetry = (eventId: string, delayMs: number): void => {
    if (!running) return;
    const timer = setTimeout(() => {
      pendingTimers.delete(timer);
      enqueue(eventId);
    }, delayMs);
    pendingTimers.add(timer);
  };

  return { enqueue, stop, deadLetters };
};

export type EventWorker = ReturnType<typeof createWorker>;