import { Module, type Provider } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import pino from "pino";
import * as z from "zod";
import { PrismaClient } from "../generated/prisma/client";
import { createWorker, type EventWorker } from "../processing/worker";
import { PrismaRawSqlReports } from "../reporting/prismaRawSqlReports";
import type { EventStore } from "../storage/eventStore";
import { PrismaEventStore } from "../storage/prismaEventStore";
import { HealthController } from "./health.controller";
import { ENQUEUE, EVENT_REPORTS, EVENT_STORE, PRISMA, WORKER } from "./tokens";
import { ShutdownService } from "./shutdown";
import { WebhooksController } from "./webhooks.controller";
import { ReportsController } from "./reports.controller";
import { EventsController } from "./events.controller";

const providers: Provider[] = [
  {
    provide: PRISMA,
    useFactory: () => {
      const connectionString = z.url().parse(process.env.DATABASE_URL);
      return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
    },
  },
  {
    provide: EVENT_STORE,
    useFactory: (prisma: PrismaClient) => new PrismaEventStore(prisma),
    inject: [PRISMA],
  },
  {
    provide: EVENT_REPORTS,
    useFactory: (prisma: PrismaClient) => new PrismaRawSqlReports(prisma),
    inject: [PRISMA],
  },
  {
    provide: WORKER,
    useFactory: (store: EventStore) =>
      createWorker(store, {
        logger: pino().child({ component: "worker" }),
        maxAttempts: 5,
        baseDelayMs: 100,
        maxDelayMs: 30_000,
      }),
    inject: [EVENT_STORE],
  },
  {
    provide: ENQUEUE,
    useFactory: (worker: EventWorker) => worker.enqueue,
    inject: [WORKER],
  },
  ShutdownService,
];

@Module({
  controllers: [
    EventsController,
    HealthController,
    ReportsController,
    WebhooksController,
  ],
  providers,
})
export class AppModule {}
