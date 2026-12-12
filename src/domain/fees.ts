import { assertNever } from "../utils/assertNever";
import type { HouseholdPet } from "./animals";
import { usd, type Money } from "./money";
import { toPounds } from "./weight";

export type RiskScore = 1 | 2 | 3 | 4 | 5;

const bands = [
  { underLbs: 25, score: 5 },
  { underLbs: 50, score: 4 },
  { underLbs: 75, score: 3 },
  { underLbs: 100, score: 2 },
] as const;

export const computeRiskScore = (pet: HouseholdPet): RiskScore => {
  const weightInLb = toPounds(pet.weight);
  const band = bands.find((b) => weightInLb < b.underLbs);
  return band?.score ?? 1;
};

export const monthlyPetFee = (score: RiskScore): Money => {
  switch (score) {
    case 5:
      return usd(0);
    case 4:
      return usd(25);
    case 3:
      return usd(50);
    case 2:
      return usd(75);
    case 1:
      return usd(100);
    default:
      return assertNever(score);
  }
};
