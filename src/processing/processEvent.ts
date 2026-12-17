import type { Animal, HouseholdPet } from "../domain/animals";
import type {
  AnimalAddedEvent,
  PartnerEvent,
  ResidentMovedInEvent,
  ResidentMovedOutEvent,
} from "../domain/events";
import { monthlyPetFee } from "../domain/fees";
import type { Money } from "../domain/money";
import { assertNever } from "../utils/assertNever";
import type { RiskScore } from "../domain/risks";
import { withTimeout } from "./withTimeout";
import { fetchRiskScore } from "./riskScoreClient";

export type AnimalOutcome =
  | { kind: "scored"; name: string; score: RiskScore; monthlyFee: Money }
  | { kind: "sent_to_review"; name: string };

export type ScoreFn = (
  pet: HouseholdPet,
  signal: AbortSignal,
) => Promise<RiskScore>;

const defaultScore: ScoreFn = (pet, signal) => fetchRiskScore(pet, { signal });

export const processEvent = async (
  event: PartnerEvent,
  score: ScoreFn = defaultScore,
): Promise<AnimalOutcome[]> => {
  switch (event.type) {
    case "resident.moved_in":
      return processResidentMovedInEvent(event, score);
    case "animal.added":
      return processAnimalAddedEvent(event, score);
    case "resident.moved_out":
      return processResidentMovedOutEvent(event, score);
    default:
      return assertNever(event);
  }
};

const processResidentMovedInEvent = (
  event: ResidentMovedInEvent,
  score: ScoreFn,
): Promise<AnimalOutcome[]> => {
  return Promise.all(
    event.data.animals.map((animal) => assessAnimal(animal, score)),
  );
};

const processAnimalAddedEvent = (
  event: AnimalAddedEvent,
  score: ScoreFn,
): Promise<AnimalOutcome[]> => {
  return Promise.all([assessAnimal(event.data.animal, score)]);
};

const processResidentMovedOutEvent = (
  _event: ResidentMovedOutEvent,
  _score: ScoreFn,
): Promise<AnimalOutcome[]> => {
  return Promise.all([]);
};

const assessAnimal = async (
  animal: Animal,
  score: ScoreFn,
): Promise<AnimalOutcome> => {
  switch (animal.kind) {
    case "assistance_animal":
      return { kind: "sent_to_review", name: animal.name };
    case "household_pet": {
      // make a human decide on pets of species 'other'
      if (animal.species === "other") {
        return { kind: "sent_to_review", name: animal.name };
      }

      const riskScore = await withTimeout(2000, (signal) =>
        score(animal, signal),
      );
      const monthlyFee = monthlyPetFee(riskScore);
      return {
        kind: "scored",
        name: animal.name,
        score: riskScore,
        monthlyFee: monthlyFee,
      };
    }
    default:
      return assertNever(animal);
  }
};
