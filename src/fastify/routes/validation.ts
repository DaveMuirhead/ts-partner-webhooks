import * as z from "zod";

type Issue = { path: string; code: string; message: string };

export const toIssues = (error: z.ZodError): Issue[] => {
  return error.issues.map((issue) => ({
    path: issue.path.join("."), // dotted path, e.g. "data.animal.weight.unit"
    code: issue.code,
    message: issue.message,
  }));
};
