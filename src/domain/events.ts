import * as z from "zod";
import { AnimalSchema } from "./animals";

/**
 * We are intentionally being lenient about unknown fields since it is ordinary
 * for partners to add new fields to payloads over time. Using z.object
 * instead of z.strictObject makes the integration more robust to partner
 * changes and avoids unnecessary and unexpected pasing failures.
 */

const ResidentIdSchema = z.string().min(1);

const EventEnvelopeSchema = z.object({
  eventId: z.string().min(1),
  occurredAt: z.iso.datetime(),
});

export const ResidentMovedInEventSchema = EventEnvelopeSchema.extend({
  type: z.literal("resident.moved_in"),
  data: z.object({
    residentId: ResidentIdSchema,
    unitId: z.string().min(1),
    animals: z.array(AnimalSchema),
  }),
});

export const AnimalAddedEventSchema = EventEnvelopeSchema.extend({
  type: z.literal("animal.added"),
  data: z.object({
    residentId: ResidentIdSchema,
    animal: AnimalSchema,
  }),
});

export const ResidentMovedOutEventSchema = EventEnvelopeSchema.extend({
  type: z.literal("resident.moved_out"),
  data: z.object({
    residentId: ResidentIdSchema,
    moveOutDate: z.iso.date(),
  }),
});

export const PartnerEventSchema = z.discriminatedUnion("type", [
  ResidentMovedInEventSchema,
  AnimalAddedEventSchema,
  ResidentMovedOutEventSchema,
]);

export type ResidentMovedInEvent = z.infer<typeof ResidentMovedInEventSchema>;
export type AnimalAddedEvent = z.infer<typeof AnimalAddedEventSchema>;
export type ResidentMovedOutEvent = z.infer<typeof ResidentMovedOutEventSchema>;
export type PartnerEvent = z.infer<typeof PartnerEventSchema>;
