import * as z from "zod";

/**
 * For this app, we don't have a lot of money math, so a simple
 * Whole Value is sufficient. For more complex cases, probably
 * Dinero would be the better choice.
 */
export const MoneySchema = z.object({
  amountCents: z.int().nonnegative(),
  currency: z.literal("USD"),
});

export type Money = z.infer<typeof MoneySchema>;

export const usd = (dollars: number): Money => ({
  amountCents: Math.round(dollars * 100),
  currency: "USD",
});
