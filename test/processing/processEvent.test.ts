import { describe, it, expect } from "vitest";
import { parseSample } from "../helpers";
import { processEvent } from "../../src/processing/processEvent";
import { PartnerEventSchema } from "../../src/domain/events";
import { usd } from "../../src/domain/money";

describe("processEvent", () => {
  it("resident.moved_in", () => {
    const sample = parseSample("moved-in.json");
    const event = PartnerEventSchema.parse(sample);

    expect(processEvent(event)).toEqual([
      { kind: "scored", name: "Biscuit", score: 3, monthlyFee: usd(50) },
      { kind: "scored", name: "Miso", score: 5, monthlyFee: usd(0) },
      { kind: "sent_to_review", name: "Juniper" },
    ]);
  });

  it("animal.added", () => {
    const sample = parseSample("animal-added.json");
    const event = PartnerEventSchema.parse(sample);

    expect(processEvent(event)).toEqual([
      { kind: "scored", name: "Pickles", score: 5, monthlyFee: usd(0) },
    ]);
  });

  it("resident.moved_out", () => {
    const sample = parseSample("moved-out.json");
    const event = PartnerEventSchema.parse(sample);

    expect(processEvent(event)).toEqual([]);
  });
});
