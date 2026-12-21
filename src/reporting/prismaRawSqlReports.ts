import * as z from "zod";
import { PartnerSchema } from "../domain/partners";
import type { PrismaClient } from "../generated/prisma/client";
import type { EventReports, PartnerProcessingStats } from "./eventReports";

/** Shape of one row returned by the raw query */
const RowSchema = z.object({
  partner: PartnerSchema,
  status: z.enum(["received", "processing", "retrying", "done", "failed"]),
  count: z.number().int(),
  avgAttempts: z.number(),
});

/**
 * Works fine, pretty readable, but puts the burden of
 * query building, type safety / casting and ensuring the
 * SQL matches the schema on the developer. The `queryRaw`
 * approach might be the right choice in cases where you
 * have a complex query that uses window functions or some
 * SQL feature that Prisma doesn't handle well/easily.
 * 
 * The `<PartnerProcessingStats[]>` result type declaration
 * for `queryRaw` is just an assertion, so rows are validated
 * with Zod.
 * 
 * The casts are necessary because Postgres return counts as
 * bigit and avg as numeric which Prisma will map to BitInt
 * and Decimal.
 */
export class PrismaRawSqlReports implements EventReports {
  constructor(private readonly prisma: PrismaClient) {}

  async processingStatsByPartner(): Promise<PartnerProcessingStats[]> {
    const rows = await this.prisma.$queryRaw<unknown[]>`
      select
        partner,
        status,
        count(*)::int as "count",
        avg(attempts)::float8 as "avgAttempts"
      from stored_events
      group by partner, status
      order by partner, status
    `;
    return z.array(RowSchema).parse(rows);
  }
}
