import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import "dotenv/config";
import { PrismaClient } from "../../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaEventStore } from "../../src/storage/prismaEventStore";
import type { EventStore } from "../../src/storage/eventStore";
import { makeStoredEvent, sampleEvent } from "../helpers";
import { EventNotFoundError } from "../../src/storage/errors";

let prisma: PrismaClient;

beforeAll(() => {
  const url = z.url().parse(process.env.TEST_DATABASE_URL);
  prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
});

afterAll(async () => {
  await prisma?.$disconnect();   // otherwise open connections can keep the test run from exiting
});

beforeEach(async () => {
  await prisma.storedEvent.deleteMany();   // every test starts from an empty table
});

describe("save", () => {
  it("successfully saves event", async () => {
    const store: EventStore = new PrismaEventStore(prisma);
    const partnerEvent = sampleEvent("moved-in.json");
    const storedEvent = makeStoredEvent(partnerEvent);
    await store.save(storedEvent);
    const found = await store.get(storedEvent.eventId);
    expect(found).toEqual(storedEvent);
  });

  it("protects saved events from outside mutation", async () => {
    const store: EventStore = new PrismaEventStore(prisma);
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
    const store: EventStore = new PrismaEventStore(prisma);
    const found = await store.get("unknown_key");
    expect(found).toBeUndefined();
  });
});

describe("exists", () => {
  it("returns true for valid key", async () => {
    const store: EventStore = new PrismaEventStore(prisma);
    const partnerEvent = sampleEvent("moved-in.json");
    const storedEvent = makeStoredEvent(partnerEvent);
    await store.save(storedEvent);
    const found = await store.exists(storedEvent.eventId);
    expect(found).toBe(true);
  });

  it("returns false for unknown key", async () => {
    const store: EventStore = new PrismaEventStore(prisma);
    const found = await store.exists("unknown_key");
    expect(found).toBe(false);
  });
});

describe("update", () => {
  it("allows changes to mutable fields", async () => {
    const store: EventStore = new PrismaEventStore(prisma);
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
    const store: EventStore = new PrismaEventStore(prisma);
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
    const store: EventStore = new PrismaEventStore(prisma);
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
    const store: EventStore = new PrismaEventStore(prisma);
    const partnerEvent = sampleEvent("moved-in.json");
    const storedEvent = makeStoredEvent(partnerEvent);
    await store.save(storedEvent);
    await expect(
      store.update("not_an_id", { status: "done" }),
    ).rejects.toBeInstanceOf(EventNotFoundError);
  });
});
