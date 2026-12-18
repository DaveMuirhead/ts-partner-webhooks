import type { Partner } from "../domain/partners";
import type { PartnerEvent } from "../domain/events";
import type { AnimalOutcome } from "../domain/outcomes";

export type EventStatus =
  "received" | "processing" | "retrying" | "done" | "failed";

export type StoredEvent = {
  eventId: string;
  partner: Partner;
  partnerEvent: PartnerEvent;
  status: EventStatus;
  attempts: number;
  lastError?: string;
  receivedAt: Date;
  outcomes?: AnimalOutcome[];
};

export type MutableEventFields = Partial<
  Pick<StoredEvent, "status" | "attempts" | "lastError" | "outcomes">
>;

export interface EventStore {
  save(stored: StoredEvent): Promise<void>;
  get(eventId: string): Promise<StoredEvent | undefined>;
  exists(eventId: string): Promise<boolean>;
  update(eventId: string, changes: MutableEventFields): Promise<void>;
}
