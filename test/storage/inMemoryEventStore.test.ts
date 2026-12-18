import { describe, expect, it } from "vitest";
import { EventNotFoundError } from "../../src/storage/errors";
import type { EventStore } from "../../src/storage/eventStore";
import { InMemoryEventStore } from "../../src/storage/inMemoryEventStore";
import { makeStoredEvent, sampleEvent } from "../helpers";

describe("save", () => {
  it("successfully saves event", async () => {
    const store: EventStore = new InMemoryEventStore();
    const partnerEvent = sampleEvent("moved-in.json");
    const storedEvent = makeStoredEvent(partnerEvent);
    await store.save(storedEvent);
    const found = await store.get(storedEvent.eventId);
    expect(found).toEqual(storedEvent);
  });

  it("protects saved events from outside mutation", async () => {
    const store: EventStore = new InMemoryEventStore();
    const partnerEvent = sampleEvent("moved-in.json");
    const storedEvent = makeStoredEvent(partnerEvent);
    await store.save(storedEvent);

    if (storedEvent.partnerEvent.type !== "resident.moved_in")
      throw new Error("fixture should be a resident.moved_in event");
    storedEvent.partnerEvent.data.animals[0]!.name = "Changed";

    const found = await store.get(storedEvent.eventId);
    if (found?.partnerEvent.type !== "resident.moved_in")
      throw new Error("expected a move-in");
    expect(found.partnerEvent.data.animals[0]?.name).toBe("Biscuit");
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
    const partnerEvent = sampleEvent("moved-in.json");
    const storedEvent = makeStoredEvent(partnerEvent);
    await store.save(storedEvent);
    const found = await store.exists(storedEvent.eventId);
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
    const partnerEvent = sampleEvent("moved-in.json");
    const storedEvent = makeStoredEvent(partnerEvent);
    await store.save(storedEvent);
    await store.update(storedEvent.eventId, {
      status: "processing",
      attempts: 100,
      lastError: "the last error",
    });
    const found = await store.get(storedEvent.eventId);
    if (found === undefined) {
      throw new Error(
        `event should not have been undefined for key ${storedEvent.eventId}`,
      );
    }
    expect(found).toEqual({
      ...storedEvent,
      status: "processing",
      attempts: 100,
      lastError: "the last error",
    });
  });

  it("changes to one mutable field doesn't affect others", async () => {
    const store: EventStore = new InMemoryEventStore();
    const partnerEvent = sampleEvent("moved-in.json");
    const storedEvent = makeStoredEvent(partnerEvent);
    await store.save(storedEvent);
    await store.update(storedEvent.eventId, {
      status: "processing",
    });
    const found = await store.get(storedEvent.eventId);
    if (found === undefined) {
      throw new Error(
        `event should not have been undefined for key ${storedEvent.eventId}`,
      );
    }
    expect(found).toEqual({ ...storedEvent, status: "processing" });
  });

  it("allows lastError to be cleared", async () => {
    const store: EventStore = new InMemoryEventStore();
    const partnerEvent = sampleEvent("moved-in.json");
    const storedEvent = makeStoredEvent(partnerEvent);
    await store.save(storedEvent);
    await store.update(storedEvent.eventId, {
      lastError: undefined,
    });
    const found = await store.get(storedEvent.eventId);
    if (found === undefined) {
      throw new Error(
        `event should not have been undefined for key ${storedEvent.eventId}`,
      );
    }
    expect(found).toEqual({ ...storedEvent, lastError: undefined });
  });

  it("throws on update of unknown event id", async () => {
    const store: EventStore = new InMemoryEventStore();
    const partnerEvent = sampleEvent("moved-in.json");
    const storedEvent = makeStoredEvent(partnerEvent);
    await store.save(storedEvent);
    await expect(
      store.update("not_an_id", { status: "done" }),
    ).rejects.toBeInstanceOf(EventNotFoundError);
  });
});
