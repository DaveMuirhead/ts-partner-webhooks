import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { HouseholdPet } from "../src/domain/animals";
import type { StoredEvent } from "../src/storage/eventStore";
import { PartnerEventSchema, type PartnerEvent } from "../src/domain/events";

export const readSample = (name: string): string =>
  readFileSync(join(import.meta.dirname, "../samples", name), "utf8");

export const parseSample = (name: string): unknown =>
  JSON.parse(readSample(name));

type Json = Record<string, unknown>;
type Path = (string | number)[];

export const parentOf = (
  obj: unknown,
  path: Path,
): { parent: Json; key: string | number } => {
  let parent = obj as Json;
  for (const key of path.slice(0, -1)) {
    parent = parent[key] as Json;
  }
  return { parent, key: path.at(-1)! };
};

export const setAt = (obj: unknown, path: Path, value: unknown): unknown => {
  const { parent, key } = parentOf(obj, path);
  parent[key] = value;
  return obj;
};

export const removeAt = (obj: unknown, path: Path): unknown => {
  const { parent, key } = parentOf(obj, path);
  delete parent[key];
  return obj;
};

export const pet = (overrides: Partial<HouseholdPet> = {}): HouseholdPet => ({
  kind: "household_pet",
  name: "Biscuit",
  species: "dog",
  breed: "Labrador",
  weight: { quantity: 40, unit: "lb" },
  ...overrides,
});

export const makeStoredEvent = (
  event: PartnerEvent,
  overrides: Partial<Omit<StoredEvent, "eventId" | "event">> = {},
): StoredEvent => ({
  eventId: event.eventId, // always taken from the event so they can't diverge
  partnerEvent: event,
  partner: "entrata",
  status: "received",
  attempts: 0,
  receivedAt: new Date("2026-12-12T15:49:00Z"),
  ...overrides,
});

export const sampleEvent = (name: string): PartnerEvent =>
  PartnerEventSchema.parse(parseSample(name));