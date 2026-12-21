import { describe, expect, it } from "vitest";
import { buildApp } from "../../src/fastify/app";
import { InMemoryEventStore } from "../../src/storage/inMemoryEventStore";

describe("GET /health", () => {
  it("returns ok", async () => {
    const app = await buildApp(
      {
        store: new InMemoryEventStore(),
        enqueue: () => {},
        reports: { processingStatsByPartner: async () => [] },
      },
      { logger: false },
    );

    /*
     * inject sends a fake HTTP request straight into Fastify's request handling,
     * without opening a port or using the network
     */
    const res = await app.inject({ method: "GET", url: "/health" });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });

    await app.close();
  });
});
