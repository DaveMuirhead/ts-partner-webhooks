import { describe, it, expect } from "vitest";
import { toPounds } from "../../src/domain/weight";

describe("toPounds", () => {
  it("returns pounds unchanged", () => {
    expect(toPounds({ quantity: 72, unit: "lb" })).toBe(72);
  });

  it("converts kilograms to pounds", () => {
    expect(toPounds({ quantity: 10, unit: "kg" })).toBeCloseTo(22.0462);
  });
});
