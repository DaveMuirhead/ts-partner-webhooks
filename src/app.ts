import Fastify, {
  type FastifyInstance,
  type FastifyServerOptions,
} from "fastify";
import type { EventStore } from "./storage/eventStore";
import { webhookRoutes } from "./routes/webhooks";
import type { EnqueueOp } from "./routes/webhooks";

export type App = FastifyInstance;

export async function buildApp(
  deps: { store: EventStore; enqueue: EnqueueOp },
  opts: FastifyServerOptions = {},
): Promise<App> {
  const app = Fastify({
    logger: true,
    ...opts,
  });

  app.get("/health", async () => {
    return { status: "ok" };
  });

  await app.register(webhookRoutes, {
    prefix: "/webhooks",
    store: deps.store,
    enqueue: deps.enqueue,
  });

  return app;
}
