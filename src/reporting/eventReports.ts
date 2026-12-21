import type { EventStatus } from "../storage/eventStore";
import type { Partner } from "../domain/partners";

export type PartnerProcessingStats = {
  partner: Partner;
  status: EventStatus;
  count: number;
  avgAttempts: number;
};

export interface EventReports {
  processingStatsByPartner(): Promise<PartnerProcessingStats[]>;
}
