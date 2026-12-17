import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computeRiskScore } from "../../src/domain/fees";
import { PermanentError, TransientError } from "../../src/processing/errors";
import type { ScoreFn } from "../../src/processing/processEvent";
import { createWorker, type WorkerOptions } from "../../src/processing/worker";
import { InMemoryEventStore } from "../../src/storage/inMemoryEventStore";
import type { Logger } from "../../src/utils/logger";
import { makeStoredEvent, sampleEvent } from "../helpers";

let store: InMemoryEventStore;
let logger: Logger;
let worker: ReturnType<typeof createWorker> | undefined;

beforeEach(() => {
  store = new InMemoryEventStore();
  logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
});

afterEach(async () => {
  await worker?.stop();
  vi.useRealTimers();
});

const makeWorker = (score: ScoreFn, overrides: Partial<WorkerOptions> = {}) =>
  (worker = createWorker(store, {
    logger,
    score,
    maxAttempts: 5,
    baseDelayMs: 100,
    maxDelayMs: 30_000,
    random: () => 0,
    ...overrides,
  }));

const saveSample = async (name: string) => {
  const stored = makeStoredEvent(sampleEvent(name));
  await store.save(stored);
  return stored;
};

const instantScore: ScoreFn = async (pet) => computeRiskScore(pet);

describe("worker", () => {
  it("a valid event ends done with attempts: 1", async () => {
    const storedEvent = await saveSample("dog-added.json");

    const w = makeWorker(instantScore);
    w.enqueue(storedEvent.eventId);
    await w.stop();

    const after = await store.get(storedEvent.eventId);
    expect(after?.status).toBe("done");
    expect(after?.attempts).toBe(1);
    expect(w.deadLetters).toEqual([]);
    expect(after?.outcomes).toEqual([
      {
        kind: "scored",
        name: "Smokey",
        score: 3,
        monthlyFee: { amountCents: 50 * 100, currency: "USD" },
      },
    ]);
  });

  it("a score function that fails twice and then succeeds ends done with attempts: 3", async () => {
    const storedEvent = await saveSample("dog-added.json");

    // replace setTimeout, etc. with versions that use a clock controlled by the test
    vi.useFakeTimers();

    // first 2 calls fail, 3+ will succeed
    const scorer = vi
      .fn(instantScore)
      .mockRejectedValueOnce(new TransientError("fail 1"))
      .mockRejectedValueOnce(new TransientError("fail 2"));

    const w = makeWorker(scorer);
    w.enqueue(storedEvent.eventId);

    /*
     * advances time by 1000ms in steps, firing timers as their due
     * time is reached, in order, and waits between timers for the
     * async stuff to happen (in this case, calling enqueue to
     * re-enqueue an event for retry)
     */
    await vi.advanceTimersByTimeAsync(1_000);

    const after = await store.get(storedEvent.eventId);
    expect(after?.status).toBe("done");
    expect(after?.attempts).toBe(3);
    expect(scorer).toHaveBeenCalledTimes(3);
  });

  it("always transient failures end failed and dead-lettered after maxAttempts", async () => {
    const storedEvent = await saveSample("dog-added.json");

    // replace setTimeout, etc. with versions that use a clock controlled by the test
    vi.useFakeTimers();

    // always fails with TransientError
    const scorer = vi
      .fn(instantScore)
      .mockRejectedValue(new TransientError("failed again"));

    const w = makeWorker(scorer, { maxAttempts: 6 });
    w.enqueue(storedEvent.eventId);

    await vi.advanceTimersByTimeAsync(1_000);

    const after = await store.get(storedEvent.eventId);
    expect(after?.status).toBe("failed");
    expect(after?.attempts).toBe(6);
    expect(after?.lastError).toBe("failed again");
    expect(after?.outcomes).toBeUndefined();
    expect(scorer).toHaveBeenCalledTimes(6);
    expect(w.deadLetters).toEqual([storedEvent.eventId]);
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ eventId: storedEvent.eventId }),
      "max attempts reached",
    );

    // verify that retries stopped after maxAttempts
    await vi.advanceTimersByTimeAsync(60_000);
    expect(scorer).toHaveBeenCalledTimes(6);
    expect((await store.get(storedEvent.eventId))?.status).toBe("failed");
  });

  it("a vendor rejection completes the event with the pet sent to review", async () => {
    const storedEvent = await saveSample("dog-added.json");

    vi.useFakeTimers();

    // always fails with PermanentError
    const scorer = vi
      .fn(instantScore)
      .mockRejectedValue(new PermanentError("end of the road"));

    const w = makeWorker(scorer);
    w.enqueue(storedEvent.eventId);

    await vi.advanceTimersByTimeAsync(1_000);

    const after = await store.get(storedEvent.eventId);
    console.log(after);
    expect(after?.status).toBe("done");
    expect(after?.attempts).toBe(1);
    expect(after?.outcomes).toEqual([
      {
        kind: "sent_to_review",
        name: "Smokey",
        reason: "vendor_rejected",
        detail: "end of the road",
      },
    ]);
    expect(worker?.deadLetters).toEqual([]);

    // verify that there are no further attempts
    await vi.advanceTimersByTimeAsync(60_000);
    expect(scorer).toHaveBeenCalledTimes(1);
    expect((await store.get(storedEvent.eventId))?.status).toBe("done");
  });

  it("a missing eventId is logged not thrown", async () => {
    vi.useFakeTimers();

    const w = makeWorker(instantScore);
    w.enqueue("doesnt_exist");

    await vi.advanceTimersByTimeAsync(1_000);

    expect(logger.error).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ eventId: "doesnt_exist" }),
      expect.stringContaining("not found"),
    );

    // prove the worker is still functional
    const storedEvent = await saveSample("dog-added.json");
    w.enqueue(storedEvent.eventId);

    await vi.advanceTimersByTimeAsync(1_000);

    const after = await store.get(storedEvent.eventId);
    expect(after?.status).toBe("done");
    expect(after?.attempts).toBe(1);
  });

  it("after stop() a worker doesn't process any more events", async () => {
    vi.useFakeTimers();

    const scorer = vi.fn(instantScore);
    const w = makeWorker(scorer);
    await w.stop();

    const storedEvent = await saveSample("dog-added.json");
    w.enqueue(storedEvent.eventId);

    await vi.advanceTimersByTimeAsync(1_000);

    expect(scorer).not.toHaveBeenCalled();

    const after = await store.get(storedEvent.eventId);
    expect(after?.status).toBe("received");
    expect(after?.attempts).toBe(0);
  });

  it("stopping cancels a pending retry", async () => {
    const storedEvent = await saveSample("dog-added.json");

    vi.useFakeTimers();

    const scorer = vi
      .fn(instantScore)
      .mockRejectedValueOnce(new TransientError("fail 1"));

    const w = makeWorker(scorer, { baseDelayMs: 1_000, random: () => 0.5 });
    w.enqueue(storedEvent.eventId);

    // advance less than initial retry threshold (500ms)
    await vi.advanceTimersByTimeAsync(100);

    expect((await store.get(storedEvent.eventId))?.status).toBe("retrying");

    await w.stop();

    // advance past the initial retry threshold
    await vi.advanceTimersByTimeAsync(2_000);

    // event is still in the state it was before stop
    const after = await store.get(storedEvent.eventId);
    expect(after?.status).toBe("retrying");
    expect(after?.attempts).toBe(1);
    expect(scorer).toHaveBeenCalledTimes(1);
  });
});
