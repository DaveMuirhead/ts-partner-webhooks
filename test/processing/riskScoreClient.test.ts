import { describe, it, expect } from "vitest";
import { fetchRiskScore } from "../../src/processing/riskScoreClient";
import { PermanentError, TransientError } from "../../src/processing/errors";
import { pet } from "../helpers";

describe("fetchRiskScore", () => {
  it("rejects with PermanentError when pet weight is invalid", async () => {
    const pet1 = pet({
      weight: { quantity: 301, unit: "lb" },
    });
    await expect(fetchRiskScore(pet1)).rejects.toBeInstanceOf(PermanentError);

    const pet2 = pet({
      weight: { quantity: 137, unit: "kg" },
    });
    await expect(fetchRiskScore(pet2)).rejects.toBeInstanceOf(PermanentError);
  });

  it("resolves with computed score when random in 0.9", async () => {
    const dog = pet();
    const score = await fetchRiskScore(dog, { random: () => 0.9 });
    expect(score).toBe(4);
  });

  it("rejects with TransientError when random is 0.2", async () => {
    const dog = pet();
    await expect(
      fetchRiskScore(dog, { random: () => 0.2 }),
    ).rejects.toBeInstanceOf(TransientError);
  });

  it("rejects with AbortError when a hung call is aborted", async () => {
    const dog = pet();
    const ac = new AbortController();
    const pending = fetchRiskScore(dog, {
      random: () => 0.03,
      signal: ac.signal,
    }); // started, not awaited
    ac.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });
});
