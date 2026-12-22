import { Controller, Get, Inject } from "@nestjs/common";
import type { EventReports } from "../reporting/eventReports";
import { EVENT_REPORTS } from "./tokens";

@Controller("reports")
export class ReportsController {
  constructor(@Inject(EVENT_REPORTS) private readonly reports: EventReports) {}

  @Get("partner-processing-stats")
  async partnerProcessingStats() {
    return {
      generatedAt: new Date().toISOString(),
      stats: await this.reports.processingStatsByPartner(),
    };
  }
}
