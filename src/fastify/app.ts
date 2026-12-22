import Fastify, {
  type FastifyInstance,
  type FastifyServerOptions,
} from "fastify";
import type { EnqueueFn } from "../processing/enqueue";
import type { EventReports } from "../reporting/eventReports";
import type { EventStore } from "../storage/eventStore";
import { eventRoutes } from "./routes/events";
import { reportRoutes } from "./routes/reports";
import { webhookRoutes } from "./routes/webhooks";

export type App = FastifyInstance;

export async function buildApp(
  deps: { store: EventStore; enqueue: EnqueueFn; reports: EventReports },
  opts: FastifyServerOptions = {},
): Promise<App> {
  const app = Fastify(opts);

  app.get("/health", async () => {
    return { status: "ok" };
  });

  await app.register(webhookRoutes, {
    prefix: "/webhooks",
    store: deps.store,
    enqueue: deps.enqueue,
  });

  await app.register(eventRoutes, { prefix: "/events", store: deps.store });

  await app.register(reportRoutes, {
    prefix: "/reports",
    reports: deps.reports,
  });

  return app;
}
