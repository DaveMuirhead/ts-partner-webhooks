import { describe, it, expect } from "vitest";
import { withTimeout } from "../../src/processing/withTimeout";
import { setTimeout as sleep } from "node:timers/promises";
import { fetchRiskScore } from "../../src/processing/riskScoreClient";
import { pet } from "../helpers";
import { PermanentError, TransientError } from "../../src/processing/errors";

describe("withTimeout", () => {
  it("resolves with its value for fast function", async () => {
    const result = await withTimeout(500, (signal) =>
      sleep(10, "done", { signal }),
    );
    expect(result).toBe("done");
  });

  it("rejects with TransientError when the call hangs past the timeout", async () => {
    await expect(
      withTimeout(50, (signal) =>
        fetchRiskScore(pet(), { random: () => 0.03, signal }),
      ),
    ).rejects.toBeInstanceOf(TransientError);
  });

  it("passes through a PermanentError raised before the timeout", async () => {
    await expect(
      withTimeout(50, (signal) =>
        fetchRiskScore(pet({ weight: { quantity: 301, unit: "lb" } }), {
          signal,
        }),
      ),
    ).rejects.toBeInstanceOf(PermanentError);
  });
});
