import { describe, it, expect } from "vitest";
import type { EventStore, StoredEvent } from "../../src/storage/eventStore";
import { InMemoryEventStore } from "../../src/storage/inMemoryEventStore";
import { EventNotFoundError } from "../../src/storage/errors";

const makeStoredEvent = (
  overrides: Partial<StoredEvent> = {},
): StoredEvent => ({
  eventId: "evt_123",
  partner: "entrata",
  event: {
    eventId: "evt_123",
    occurredAt: "2026-12-12T15:05:00Z",
    type: "resident.moved_in",
    data: {
      residentId: "res_123",
      unitId: "201",
      animals: [
        {
          kind: "household_pet",
          name: "Brutus",
          species: "dog",
          breed: "Italian Maremma",
          weight: { quantity: 120, unit: "lb" },
        },
      ],
    },
  },
  status: "received",
  attempts: 0,
  receivedAt: new Date("2026-12-12T15:49:00Z"),
  ...overrides,
});

describe("save", () => {
  it("successfully saves event", async () => {
    const store: EventStore = new InMemoryEventStore();
    const event: StoredEvent = makeStoredEvent();
    await store.save(event);
    const found = await store.get(event.eventId);
    expect(found).toEqual(event);
  });

  it("protects saved events from outside mutation", async () => {
    const store: EventStore = new InMemoryEventStore();
    const event: StoredEvent = makeStoredEvent();
    await store.save(event);

    if (event.event.type !== "resident.moved_in")
      throw new Error("fixture should be a resident.moved_in event");
    event.event.data.animals[0]!.name = "Changed";

    const found = await store.get(event.eventId);
    if (found?.event.type !== "resident.moved_in")
      throw new Error("expected a move-in");
    expect(found.event.data.animals[0]?.name).toBe("Brutus");
  });
});

describe("get", () => {
  it("returns undefined for unknown key", async () => {
    const store: EventStore = new InMemoryEventStore();
    const found = await store.get("unknown_key");
    expect(found).toBeUndefined();
  });
});

describe("exists", () => {
  it("returns true for valid key", async () => {
    const store: EventStore = new InMemoryEventStore();
    const event: StoredEvent = makeStoredEvent();
    await store.save(event);
    const found = await store.exists(event.eventId);
    expect(found).toBe(true);
  });

  it("returns false for unknown key", async () => {
    const store: EventStore = new InMemoryEventStore();
    const found = await store.exists("unknown_key");
    expect(found).toBe(false);
  });
});

describe("update", () => {
  it("allows changes to mutable fields", async () => {
    const store: EventStore = new InMemoryEventStore();
    const event: StoredEvent = makeStoredEvent();
    await store.save(event);
    await store.update(event.eventId, {
      status: "processing",
      attempts: 100,
      lastError: "the last error",
    });
    const found = await store.get(event.eventId);
    if (found === undefined) {
      throw new Error(
        `event should not have been undefined for key ${event.eventId}`,
      );
    }
    expect(found).toEqual({
      ...event,
      status: "processing",
      attempts: 100,
      lastError: "the last error",
    });
  });

  it("changes to one mutable field doesn't affect others", async () => {
    const store: EventStore = new InMemoryEventStore();
    const event: StoredEvent = makeStoredEvent();
    await store.save(event);
    await store.update(event.eventId, {
      status: "processing",
    });
    const found = await store.get(event.eventId);
    if (found === undefined) {
      throw new Error(
        `event should not have been undefined for key ${event.eventId}`,
      );
    }
    expect(found).toEqual({ ...event, status: "processing" });
  });

  it("allows lastError to be cleared", async () => {
    const store: EventStore = new InMemoryEventStore();
    const event: StoredEvent = makeStoredEvent();
    await store.save(event);
    await store.update(event.eventId, {
      lastError: undefined,
    });
    const found = await store.get(event.eventId);
    if (found === undefined) {
      throw new Error(
        `event should not have been undefined for key ${event.eventId}`,
      );
    }
    expect(found).toEqual({ ...event, lastError: undefined });
  });

  it("throws on update of unknown event id", async () => {
    const store: EventStore = new InMemoryEventStore();
    const event: StoredEvent = makeStoredEvent();
    await store.save(event);
    await expect(
      store.update("not_an_id", { status: "done" }),
    ).rejects.toBeInstanceOf(EventNotFoundError);
  });
});
