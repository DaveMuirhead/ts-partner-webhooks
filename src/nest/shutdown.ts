import { Inject, Injectable, type OnApplicationShutdown } from "@nestjs/common";
import type { PrismaClient } from "../generated/prisma/client";
import type { EventWorker } from "../processing/worker";
import { PRISMA, WORKER } from "./tokens";

@Injectable()
export class ShutdownService implements OnApplicationShutdown {
  constructor(
    @Inject(WORKER) private readonly worker: EventWorker,
    @Inject(PRISMA) private readonly prisma: PrismaClient,
  ) {}

  async onApplicationShutdown(signal?: string): Promise<void> {
    await this.worker.stop();         // finish the in-flight event, cancel pending retries
    await this.prisma.$disconnect();  // only after the worker's last database update
  }
}