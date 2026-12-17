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
import { PermanentError, TransientError } from "./errors";
import { errorMessage } from "../utils/errors";

type ReviewReason =
  "assistance_animal" | "unsupported_species" | "vendor_rejected";

export type AnimalOutcome =
  | { kind: "scored"; name: string; score: RiskScore; monthlyFee: Money }
  | {
      kind: "sent_to_review";
      name: string;
      reason: ReviewReason;
      detail?: string;
    };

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

const processResidentMovedInEvent = async (
  event: ResidentMovedInEvent,
  score: ScoreFn,
): Promise<AnimalOutcome[]> => {
  const results = await Promise.allSettled(
    event.data.animals.map((animal) => assessAnimal(animal, score)),
  );

  const transient = results.filter(
    (r): r is PromiseRejectedResult =>
      r.status === "rejected" && r.reason instanceof TransientError,
  );
  if (transient.length > 0) {
    throw new TransientError(`${transient.length} pet(s) could not be scored`, {
      cause: new AggregateError(transient.map((r) => r.reason)),
    });
  }

  return results.map((result, i): AnimalOutcome => {
    if (result.status === "fulfilled") {
      return result.value;
    }

    throw result.reason;
  });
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
      return {
        kind: "sent_to_review",
        name: animal.name,
        reason: "assistance_animal",
      };
    case "household_pet": {
      // make a human decide on pets of species 'other'
      if (animal.species === "other") {
        return {
          kind: "sent_to_review",
          name: animal.name,
          reason: "unsupported_species",
        };
      }

      let riskScore: RiskScore;
      try {
        riskScore = await withTimeout(2000, (signal) => score(animal, signal));
      } catch (err) {
        if (err instanceof PermanentError) {
          return {
            kind: "sent_to_review",
            name: animal.name,
            reason: "vendor_rejected",
            detail: errorMessage(err),
          };
        }
        throw err;
      }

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
