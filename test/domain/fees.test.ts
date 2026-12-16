import { describe, it, expect } from "vitest";
import type { AssistanceAnimal, HouseholdPet } from "../../src/domain/animals";
import { computeRiskScore, monthlyPetFee } from "../../src/domain/fees";
import { usd } from "../../src/domain/money";
import type { RiskScore } from "../../src/domain/risks";

const pet = (overrides: Partial<HouseholdPet> = {}): HouseholdPet => ({
  kind: "household_pet",
  name: "Biscuit",
  species: "dog",
  breed: "Labrador",
  weight: { quantity: 40, unit: "lb" },
  ...overrides,
});

const juniper: AssistanceAnimal = {
  kind: "assistance_animal",
  name: "Juniper",
  species: "dog",
  documentationUrl: "https://example.com/docs/juniper.pdf",
};

/* prove the compiler rejects assistance animals in computeRiskScore */
describe("type-level rules", () => {
  it("assistance animals cannot be risk-scored", () => {
    const attempt = () => {
      // @ts-expect-error assistance animals are not household pets
      computeRiskScore(juniper);
    };
    expect(attempt).toBeTypeOf("function");
  });
});

describe("computeRiskScore", () => {
  /* pounds */
  it.each([
    [24, 5],
    [25, 4],
    [49, 4],
    [50, 3],
    [74, 3],
    [75, 2],
    [99, 2],
    [100, 1],
    [110, 1],
  ])("%i lb scores %i", (lbs, expected) => {
    expect(
      computeRiskScore(pet({ weight: { quantity: lbs, unit: "lb" } })),
    ).toBe(expected);
  });

  /* kilograms */
  it.each([
    [11, 5],
    [12, 4],
    [22, 4],
    [23, 3],
    [34, 3],
    [35, 2],
    [45, 2],
    [46, 1],
    [50, 1],
  ])("%i lb scores %i", (kgs, expected) => {
    expect(
      computeRiskScore(pet({ weight: { quantity: kgs, unit: "kg" } })),
    ).toBe(expected);
  });
});

const cases: [RiskScore, number][] = [
  [5, 0],
  [4, 25],
  [3, 50],
  [2, 75],
  [1, 100],
];

describe("monthlyPetFee", () => {
  it.each(cases)("score %i fee is $%i", (score, dollars) => {
    expect(monthlyPetFee(score)).toEqual(usd(dollars));
  });
});
