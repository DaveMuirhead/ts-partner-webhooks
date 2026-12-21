import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { buildApp } from "../../../src/fastify/app";
import type { App } from "../../../src/fastify/app";
import { InMemoryEventStore } from "../../../src/storage/inMemoryEventStore";
import { setAt, parseSample, readSample } from "../../helpers";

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

describe("POST /webhooks/:partner", () => {
  it("accepts a valid event with 202", async () => {
    /*
     * inject sends a fake HTTP request straight into Fastify's request handling,
     * without opening a port or using the network
     */
    const res = await app.inject({
      method: "POST",
      url: "/webhooks/yardi",
      headers: { "content-type": "application/json" },
      payload: readSample("moved-in.json"),
    });

    expect(res.statusCode).toBe(202);
    expect(res.json()).toEqual({ eventId: "evt_1001" });
    expect(enqueued).toEqual(["evt_1001"]);

    // prove it's really in the event store
    const stored = await store.get("evt_1001");
    expect(stored?.status).toBe("received");
    expect(stored?.partner).toBe("yardi");
  });

  it("same payload twice returns duplicate", async () => {
    const res1 = await app.inject({
      method: "POST",
      url: "/webhooks/yardi",
      headers: { "content-type": "application/json" },
      payload: readSample("moved-in.json"),
    });
    expect(res1.statusCode).toBe(202);
    expect(res1.json()).toEqual({ eventId: "evt_1001" });
    expect(enqueued).toEqual(["evt_1001"]);

    const afterRes1 = store.get("evt_1001");

    const res2 = await app.inject({
      method: "POST",
      url: "/webhooks/yardi",
      headers: { "content-type": "application/json" },
      payload: readSample("moved-in.json"),
    });
    expect(res2.statusCode).toBe(200);
    expect(res2.json()).toEqual({ eventId: "evt_1001", duplicate: true });
    expect(enqueued).toEqual(["evt_1001"]);

    const afterRes2 = store.get("evt_1001");
    expect(afterRes1).toEqual(afterRes2);
  });

  it("unknown partner returns 404", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/webhooks/notapartner",
      headers: { "content-type": "application/json" },
      payload: readSample("moved-in.json"),
    });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({
      error: "unknown_partner",
      partner: "notapartner",
    });
    expect(enqueued).toEqual([]);
  });

  it("invalid body returns 400", async () => {
    const payload = setAt(
      parseSample("animal-added.json"),
      ["data", "animal", "weight", "unit"],
      "ounces",
    );

    const res = await app.inject({
      method: "POST",
      url: "/webhooks/entrata",
      headers: { "content-type": "application/json" },
      payload: JSON.stringify(payload),
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().issues[0].path).toBe("data.animal.weight.unit");
    expect(enqueued).toEqual([]);
  });
});
