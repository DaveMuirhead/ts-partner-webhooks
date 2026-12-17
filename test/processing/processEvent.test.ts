import { describe, it, expect, vi } from "vitest";
import { sampleEvent } from "../helpers";
import { processEvent, type ScoreFn } from "../../src/processing/processEvent";
import { usd } from "../../src/domain/money";
import { computeRiskScore } from "../../src/domain/fees";

describe("processEvent", () => {
  const instantScore: ScoreFn = async (pet) => computeRiskScore(pet);

  it("resident.moved_in", async () => {
    const event = sampleEvent("moved-in.json");

    await expect(processEvent(event, instantScore)).resolves.toEqual([
      { kind: "scored", name: "Biscuit", score: 3, monthlyFee: usd(50) },
      { kind: "scored", name: "Miso", score: 5, monthlyFee: usd(0) },
      { kind: "sent_to_review", name: "Juniper", reason: "assistance_animal" },
    ]);
  });

  it("animal.added", async () => {
    const event = sampleEvent("animal-added.json");

    await expect(processEvent(event, instantScore)).resolves.toEqual([
      {
        kind: "sent_to_review",
        name: "Pickles",
        reason: "unsupported_species",
      },
    ]);
  });

  it("resident.moved_out", async () => {
    const event = sampleEvent("moved-out.json");

    await expect(processEvent(event, instantScore)).resolves.toEqual([]);
  });

  it("scoring service is only called for household pets that are dogs or cats", async () => {
    const event = sampleEvent("moved-in.json");

    const score = vi.fn(instantScore);
    await processEvent(event, score);
    // should be called for 2 household pets but not for assistance animal
    expect(score).toHaveBeenCalledTimes(2);
  });

  it("scoring service is not called for household pets species 'other'", async () => {
    const event = sampleEvent("animal-added.json");

    const score = vi.fn(instantScore);
    await processEvent(event, score);
    expect(score).not.toHaveBeenCalled();
  });
});
