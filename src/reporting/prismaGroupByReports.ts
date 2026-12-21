import { PartnerSchema } from "../domain/partners";
import type { PrismaClient } from "../generated/prisma/client";
import type { EventReports, PartnerProcessingStats } from "./eventReports";

export class PrismaGroupByReports implements EventReports {
  constructor(private readonly prisma: PrismaClient) {}

  async processingStatsByPartner(): Promise<PartnerProcessingStats[]> {
    const aggregations = await this.prisma.storedEvent.groupBy({
      by: ["partner", "status"],
      _avg: { attempts: true },
      _count: { _all: true },
      orderBy: [{ partner: "asc" }, { status: "asc" }],
    });
    return aggregations.map((a) => ({
      partner: PartnerSchema.parse(a.partner),
      status: a.status,
      count: a._count._all,
      avgAttempts: a._avg.attempts ?? 0,
    }));
  }
}
