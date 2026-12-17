import type { Money } from "./money";
import type { RiskScore } from "./risks";

export type ReviewReason =
  "assistance_animal" | "unsupported_species" | "vendor_rejected";

export type AnimalOutcome =
  | { kind: "scored"; name: string; score: RiskScore; monthlyFee: Money }
  | {
      kind: "sent_to_review";
      name: string;
      reason: ReviewReason;
      detail?: string;
    };
