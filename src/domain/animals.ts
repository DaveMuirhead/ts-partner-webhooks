import * as z from "zod";
import { WeightSchema } from "./weight";

export const HouseholdPetSchema = z.object({
  kind: z.literal("household_pet"),
  name: z.string().trim().min(1),
  species: z.enum(["dog", "cat", "other"]),
  breed: z.string(),
  weight: WeightSchema,
});

export const AssistanceAnimalSchema = z.object({
  kind: z.literal("assistance_animal"),
  name: z.string().trim().min(1),
  species: z.string(),
  documentationUrl: z.url({ protocol: /^https$/ }),
});

export const AnimalSchema = z.discriminatedUnion("kind", [
  HouseholdPetSchema,
  AssistanceAnimalSchema,
]);

export type HouseholdPet = z.infer<typeof HouseholdPetSchema>;
export type AssistanceAnimal = z.infer<typeof AssistanceAnimalSchema>;
export type Animal = z.infer<typeof AnimalSchema>;
