import "reflect-metadata";

import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ENQUEUE, EVENT_STORE } from "../../src/nest/tokens";
import { WebhooksController } from "../../src/nest/webhooks.controller";
import { InMemoryEventStore } from "../../src/storage/inMemoryEventStore";
import { readSample } from "../helpers";

describe("WebhooksController (NestJS)", () => {
  let app: NestFastifyApplication;
  let store: InMemoryEventStore;
  let enqueued: string[];

  beforeEach(async () => {
    store = new InMemoryEventStore();
    enqueued = [];

    // 1. Build a module with just this controller and the two things it injects.
    const moduleRef = await Test.createTestingModule({
      controllers: [WebhooksController],
      providers: [
        { provide: EVENT_STORE, useValue: store },
        {
          provide: ENQUEUE,
          useValue: (id: string) => {
            enqueued.push(id);
          },
        },
      ],
    }).compile();

    // 2. Turn the module into a running app on the Fastify adapter (no port opened).
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it("accepts a new event with 202 and enqueues it once", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/webhooks/yardi",
      headers: { "content-type": "application/json" },
      payload: readSample("moved-in.json"),
    });

    expect(res.statusCode).toBe(202);
    expect(res.json()).toEqual({ eventId: "evt_1001" });
    expect(enqueued).toEqual(["evt_1001"]);
    expect((await store.get("evt_1001"))?.status).toBe("received");
  });

  it("answers a duplicate with 200 and does not enqueue it again", async () => {
    const post = () =>
      app.inject({
        method: "POST",
        url: "/webhooks/yardi",
        headers: { "content-type": "application/json" },
        payload: readSample("moved-in.json"),
      });

    await post();
    const second = await post();

    expect(second.statusCode).toBe(200);
    expect(second.json()).toEqual({ eventId: "evt_1001", duplicate: true });
    expect(enqueued).toEqual(["evt_1001"]); // still only once
  });
});
