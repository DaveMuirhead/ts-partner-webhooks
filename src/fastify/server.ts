import "dotenv/config";
import * as z from "zod";
import { buildApp } from "./app";
// import { InMemoryEventStore } from "./storage/inMemoryEventStore";
import { PrismaPg } from "@prisma/adapter-pg";
import pino from "pino";
import { PrismaClient } from "../generated/prisma/client";
import { createWorker } from "../processing/worker";
import { PrismaGroupByReports } from "../reporting/prismaGroupByReports";
import { PrismaEventStore } from "../storage/prismaEventStore";
// import { PrismaRawSqlReports } from "./reporting/prismaRawSqlReports";

const logger = pino();

const port = z.coerce
  .number()
  .int()
  .min(1)
  .max(65535)
  .default(3000)
  .parse(process.env.PORT);

// const store = new InMemoryEventStore();

const databaseUrl = z.url().parse(process.env.DATABASE_URL);
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
  log: ["query", "info", "warn", "error"],
});
const store = new PrismaEventStore(prisma);

const worker = createWorker(store, {
  logger: logger.child({ component: "worker" }),
  maxAttempts: 5,
  baseDelayMs: 100,
  maxDelayMs: 30000,
});

const reports = new PrismaGroupByReports(prisma);
// const reports = new PrismaRawSqlReports(prisma);

const app = await buildApp(
  { store, enqueue: worker.enqueue, reports: reports },
  { loggerInstance: logger },
);

const shutdown = async (signal: string) => {
  app.log.info({ signal }, "shutting down");
  await app.close(); // stop accepting requests, finish in-flight ones
  await worker.stop(); // finish or cancel in-flight processing
  await prisma.$disconnect();
  process.exit(0);
};

process.on("SIGTERM", () => void shutdown("SIGTERM")); // sent by Docker, Kubernetes, ECS
process.on("SIGINT", () => void shutdown("SIGINT")); // Ctrl+C in your terminal

try {
  await app.listen({ port: port });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
