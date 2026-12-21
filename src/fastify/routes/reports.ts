import type { FastifyPluginAsync } from "fastify";
import type { EventReports } from "../../reporting/eventReports";

export type ReportFn = (eventId: string) => void;

type ReportRoutesOptions = {
  reports: EventReports;
};

export const reportRoutes: FastifyPluginAsync<ReportRoutesOptions> = async (
  app,
  opts,
) => {
  app.get("/partner-processing-stats", async (request, reply) => {
    const stats = await opts.reports.processingStatsByPartner();
    return reply.code(202).send({
      generated: new Date().toISOString(),
      stats: stats,
    });
  });
};
