import type { Animal } from "../domain/animals";
import type {
  AnimalAddedEvent,
  PartnerEvent,
  ResidentMovedInEvent,
  ResidentMovedOutEvent,
} from "../domain/events";
import { computeRiskScore, monthlyPetFee } from "../domain/fees";
import type { Money } from "../domain/money";
import { assertNever } from "../utils/assertNever";
import type { RiskScore } from "../domain/risks";

export type AnimalOutcome =
  | { kind: "scored"; name: string; score: RiskScore; monthlyFee: Money }
  | { kind: "sent_to_review"; name: string };

export const processEvent = (event: PartnerEvent): AnimalOutcome[] => {
  switch (event.type) {
    case "resident.moved_in":
      return processResidentMovedInEvent(event);
    case "animal.added":
      return processAnimalAddedEvent(event);
    case "resident.moved_out":
      return processResidentMovedOutEvent(event);
    default:
      return assertNever(event);
  }
};

const processResidentMovedInEvent = (
  event: ResidentMovedInEvent,
): AnimalOutcome[] => {
  return event.data.animals.map(assessAnimal);
};

const processAnimalAddedEvent = (
  event: AnimalAddedEvent,
): AnimalOutcome[] => {
  return [assessAnimal(event.data.animal)];
};

const processResidentMovedOutEvent = (
  event: ResidentMovedOutEvent,
): AnimalOutcome[] => {
  return [];
};

const assessAnimal = (animal: Animal): AnimalOutcome => {
  switch (animal.kind) {
    case "assistance_animal":
      return { kind: "sent_to_review", name: animal.name };
    case "household_pet": {
      const riskScore = computeRiskScore(animal);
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
