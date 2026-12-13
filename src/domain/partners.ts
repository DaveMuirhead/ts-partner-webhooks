import * as z from "zod";

export const PartnerSchema = z.enum(["yardi", "entrata", "realpage"]);

export type Partner = z.infer<typeof PartnerSchema>;
