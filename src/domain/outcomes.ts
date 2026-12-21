import * as z from "zod";
import { MoneySchema } from "./money";
import { RiskScoreSchema } from "./risks";

export const ReviewReasonSchema = z.enum([
  "assistance_animal",
  "unsupported_species",
  "vendor_rejected",
]);

export type ReviewReason = z.infer<typeof ReviewReasonSchema>;

const BaseOutcomeSchema = z.object({
  name: z.string().min(1),
});

export const ScoredOutcomeSchema = BaseOutcomeSchema.extend({
  kind: z.literal("scored"),
  score: RiskScoreSchema,
  monthlyFee: MoneySchema,
});

export const SentToReviewOutcomeSchema = BaseOutcomeSchema.extend({
  kind: z.literal("sent_to_review"),
  reason: ReviewReasonSchema,
  detail: z.string().optional(),
});

export const AnimalOutcomeSchema = z.discriminatedUnion("kind", [
  ScoredOutcomeSchema,
  SentToReviewOutcomeSchema,
]);

export type AnimalOutcome = z.infer<typeof AnimalOutcomeSchema>;
