import { z } from "zod";
import {
  localA1CancelSchema,
  localA1CompleteSchema,
  LOCAL_A1_START_MAX_BYTES,
  LOCAL_A1_COMPLETE_MAX_BYTES,
  LOCAL_A1_CANCEL_MAX_BYTES,
} from "./local-a1-contract.ts";
import { localA1StartSchema } from "./local-a1-session-contract.ts";
import { readLimitedBody } from "./utils/limited-body.ts";

export class LocalA1RequestError extends Error {
  readonly status: 400 | 403 | 405 | 413 | 415 | 503;
  constructor(status: LocalA1RequestError["status"]) {
    super("Não foi possível processar a solicitação de assinatura A1.");
    this.status = status;
  }
}

/** Unmounted future same-origin POST contract. expectedOrigin is derived
 * from the reviewed server configuration, never Host or request.url. */
export async function readLocalA1Request<T extends z.ZodType>(
  request: Request,
  expectedOrigin: string,
  schema: T,
  maxBytes: number,
): Promise<z.output<T>> {
  if (request.method !== "POST") throw new LocalA1RequestError(405);
  if (!expectedOrigin) throw new LocalA1RequestError(503);
  if (
    request.headers.get("origin") !== expectedOrigin ||
    (request.headers.has("sec-fetch-site") &&
      request.headers.get("sec-fetch-site") !== "same-origin")
  )
    throw new LocalA1RequestError(403);
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !==
      "application/json" ||
    (request.headers.has("content-encoding") &&
      request.headers.get("content-encoding") !== "identity")
  )
    throw new LocalA1RequestError(415);
  const length = request.headers.get("content-length");
  if (
    length !== null &&
    (!/^\d+$/.test(length) || !Number.isSafeInteger(Number(length)))
  )
    throw new LocalA1RequestError(400);
  if (length !== null && Number(length) > maxBytes)
    throw new LocalA1RequestError(413);
  try {
    const bytes = await readLimitedBody(request, maxBytes);
    if (!bytes) throw new LocalA1RequestError(413);
    if (length !== null && Number(length) !== bytes.length)
      throw new LocalA1RequestError(400);
    const parsed = schema.safeParse(
      JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
    );
    if (!parsed.success) throw new LocalA1RequestError(400);
    return parsed.data;
  } catch (error) {
    if (error instanceof LocalA1RequestError) throw error;
    throw new LocalA1RequestError(400);
  }
}

export const readLocalA1Start = (request: Request, origin: string) =>
  readLocalA1Request(
    request,
    origin,
    localA1StartSchema,
    LOCAL_A1_START_MAX_BYTES,
  );
export const readLocalA1Complete = (request: Request, origin: string) =>
  readLocalA1Request(
    request,
    origin,
    localA1CompleteSchema,
    LOCAL_A1_COMPLETE_MAX_BYTES,
  );
export const readLocalA1Cancel = (request: Request, origin: string) =>
  readLocalA1Request(
    request,
    origin,
    localA1CancelSchema,
    LOCAL_A1_CANCEL_MAX_BYTES,
  );
