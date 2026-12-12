import * as z from "zod";
import { assertNever } from "../utils/assertNever";

/**
 * Defines a Whole Value for weight that keeps the quantity
 * and unit together in a Value Object.
 */
export const WeightSchema = z.object({
  quantity: z.number().positive(),
  unit: z.enum(["lb", "kg"]),
});

export type Weight = z.infer<typeof WeightSchema>;

const lbPerKg = 2.20462;

export const toPounds = (w: Weight): number => {
  switch (w.unit) {
    case "kg":
      return w.quantity * lbPerKg;
    case "lb":
      return w.quantity;
    default:
      return assertNever(w.unit);
  }
};
