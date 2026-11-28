import { z } from "zod";
import {
  signingSubmissionSchema,
  signingFieldSubmissionSchema,
} from "./schemas/field.ts";
import { localA1PublicChainSchema } from "./local-a1-contract.ts";

const fields = signingFieldSubmissionSchema.options;
const strictFields = z.union([
  fields[0].strict(),
  fields[1].strict(),
  fields[2].strict(),
  fields[3].strict(),
  fields[4].strict(),
  fields[5].strict(),
  fields[6].strict(),
]);
export const localA1SubmissionSchema = signingSubmissionSchema
  .omit({ reauthentication: true })
  .extend({ fields: z.array(strictFields) })
  .strict();
export const localA1StartSchema = z
  .object({
    submission: localA1SubmissionSchema,
    certificates: localA1PublicChainSchema,
  })
  .strict();
export type LocalA1Submission = z.infer<typeof localA1SubmissionSchema>;
