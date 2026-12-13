import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PartnerEventSchema } from "../../src/domain/events";

const loadSample = (name: string): unknown => {
  return JSON.parse(
    readFileSync(join(import.meta.dirname, "../../samples", name), "utf8"),
  );
};

describe("valid payload parses successfully", () => {
  it.each(["moved-in.json", "animal-added.json", "moved-out.json"])(
    "%s",
    (name) => {
      const sample = loadSample(name);
      const result = PartnerEventSchema.safeParse(sample);
      expect(result.success).toBe(true);
    },
  );
});

type Json = Record<string, unknown>;
type Path = (string | number)[];

const parentOf = (
  obj: unknown,
  path: Path,
): { parent: Json; key: string | number } => {
  let parent = obj as Json;
  for (const key of path.slice(0, -1)) {
    parent = parent[key] as Json;
  }
  return { parent, key: path.at(-1)! };
};

const setAt = (
  obj: unknown,
  path: Path,
  value: unknown,
): unknown => {
  const { parent, key } = parentOf(obj, path);
  parent[key] = value;
  return obj;
};

const removeAt = (obj: unknown, path: Path): unknown => {
  const { parent, key } = parentOf(obj, path);
  delete parent[key];
  return obj;
};

describe("invalid payloads are rejected at the right path", () => {
  it.each([
    {
      why: "unknown kind",
      file: "animal-added.json",
      path: ["data", "animal", "kind"],
      value: "pet_pig",
      code: "invalid_union",
    },
    {
      why: "blank name",
      file: "animal-added.json",
      path: ["data", "animal", "name"],
      value: "   ",
      code: "too_small",
    },
    {
      why: "unknown species",
      file: "animal-added.json",
      path: ["data", "animal", "species"],
      value: "pig",
      code: "invalid_value",
    },
    {
      why: "unknown weight unit",
      file: "animal-added.json",
      path: ["data", "animal", "weight", "unit"],
      value: "ounce",
      code: "invalid_value",
    },
    {
      why: "bad timestamp",
      file: "animal-added.json",
      path: ["occurredAt"],
      value: "12/12/2026",
      code: "invalid_format",
    },
    {
      why: "not a URL",
      file: "moved-in.json",
      path: ["data", "animals", 2, "documentationUrl"],
      value: "notaurl",
      code: "invalid_format",
    },
    {
      why: "not a valid HTTP scheme",
      file: "moved-in.json",
      path: ["data", "animals", 2, "documentationUrl"],
      value: "http://example.com/docs/juniper.pdf",
      code: "invalid_format",
    },
  ])("$why", ({ file, path, value, code }) => {
    const result = PartnerEventSchema.safeParse(
      setAt(loadSample(file), path, value),
    );
    if (result.success) throw new Error("expected validation to fail");
    expect(result.error.issues[0]?.path).toEqual(path);
    expect(result.error.issues[0]?.code).toEqual(code);
  });
});

describe("payloads with missing fields are rejected", () => {
  it.each([
    {
      why: "eventId",
      file: "animal-added.json",
      path: ["eventId"],
      code: "invalid_type",
    },
    {
      why: "occurredAt",
      file: "animal-added.json",
      path: ["occurredAt"],
      code: "invalid_type",
    },
    {
      why: "residentId",
      file: "animal-added.json",
      path: ["data", "residentId"],
      code: "invalid_type",
    },
    {
      why: "weight",
      file: "animal-added.json",
      path: ["data", "animal", "weight"],
      code: "invalid_type",
    },
  ])("$why", ({ file, path, code }) => {
    const result = PartnerEventSchema.safeParse(
      removeAt(loadSample(file), path),
    );
    if (result.success) throw new Error("expected validation to fail");
    expect(result.error.issues[0]?.path).toEqual(path);
    expect(result.error.issues[0]?.code).toEqual(code);
  });
});
