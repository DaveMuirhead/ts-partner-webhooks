import * as z from "zod";

export const RiskScoreSchema = z.literal([1, 2, 3, 4, 5]);
export type RiskScore = z.infer<typeof RiskScoreSchema>;
