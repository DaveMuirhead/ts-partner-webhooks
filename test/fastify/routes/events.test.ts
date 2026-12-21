import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { App } from "../../../src/fastify/app";
import { buildApp } from "../../../src/fastify/app";
import { InMemoryEventStore } from "../../../src/storage/inMemoryEventStore";
import { makeStoredEvent, sampleEvent } from "../../helpers";

let store: InMemoryEventStore;
let app: App;
let enqueued: string[];

beforeEach(async () => {
  store = new InMemoryEventStore();
  enqueued = [];
  app = await buildApp(
    {
      store,
      enqueue: (id) => {
        enqueued.push(id);
      },
      reports: { processingStatsByPartner: async () => [] },
    },
    { logger: false },
  );
});

afterEach(async () => {
  await app.close();
});

describe("GET /events/:id", () => {
  it("unknown event returns 404 with unknown_event", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/events/notaneventid",
      headers: { "content-type": "application/json" },
    });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({
      error: "unknown_event",
      eventId: "notaneventid",
    });
  });

  it("known event returns 200 with event data", async () => {
    const event = makeStoredEvent(sampleEvent("dog-added.json"), {
      partner: "realpage",
      status: "retrying",
      attempts: 2,
      lastError: "timed out after 2000 ms",
      outcomes: [
        {
          kind: "scored",
          name: "Smokey",
          score: 3,
          monthlyFee: { amountCents: 50 * 100, currency: "USD" },
        },
      ],
    });
    await store.save(event);

    const res = await app.inject({
      method: "GET",
      url: `/events/${event.eventId}`,
      headers: { "content-type": "application/json" },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      eventId: event.eventId,
      partner: "realpage",
      status: "retrying",
      attempts: 2,
      lastError: "timed out after 2000 ms",
      receivedAt: "2026-12-12T15:49:00.000Z",
      outcomes: [
        {
          kind: "scored",
          name: "Smokey",
          score: 3,
          monthlyFee: { amountCents: 50 * 100, currency: "USD" },
        },
      ],
    });
  });
});
