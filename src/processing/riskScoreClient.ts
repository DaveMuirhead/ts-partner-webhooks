import type { HouseholdPet } from "../domain/animals";
import type { RiskScore } from "../domain/risks";
import { setTimeout as sleep } from "node:timers/promises";
import { PermanentError, TransientError } from "./errors";
import { computeRiskScore } from "../domain/fees";

const randomInt = (
  min: number,
  max: number,
  random: () => number = Math.random,
): number => Math.floor(random() * (max - min + 1)) + min;

export const fetchRiskScore = async (
  pet: HouseholdPet,
  options: { random?: () => number; signal?: AbortSignal } = {},
): Promise<RiskScore> => {
  if (pet.species === "other") {
    throw new PermanentError(
      `risk scoring not supported for species "${pet.species}"`,
    );
  }
  const random = options.random ?? Math.random;
  const roll = random();
  const delayMs = randomInt(200, 800, random);
  
  if (roll < 0.05) {
    await sleep(60 * 60 * 1000, undefined, { signal: options.signal }); // effectively hung
    throw new TransientError("risk score service did not respond");
  }

  await sleep(delayMs, undefined, { signal: options.signal });
  if (roll < 0.35) throw new TransientError("risk score service unavailable");
  return computeRiskScore(pet);
};
