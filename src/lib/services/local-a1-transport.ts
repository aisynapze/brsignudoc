import { z } from "zod";
import {
  localA1EndpointsSchema,
  localA1ChallengeSchema,
  localA1CompletionResponseSchema,
  localA1CompleteSchema,
  localA1CancelSchema,
  localA1CancelResponseSchema,
  LOCAL_A1_START_MAX_BYTES,
  LOCAL_A1_COMPLETE_MAX_BYTES,
  LOCAL_A1_CANCEL_MAX_BYTES,
  LOCAL_A1_RESPONSE_MAX_BYTES,
  type LocalA1Endpoints,
  type LocalA1CompletionResponse,
  type LocalA1Challenge,
} from "../local-a1-contract.ts";
import {
  localA1StartSchema,
  type LocalA1Submission,
} from "../local-a1-session-contract.ts";
import { readLimitedBody } from "../utils/limited-body.ts";

export interface LocalA1Transport {
  start(
    submission: LocalA1Submission,
    certificates: readonly string[],
    signal: AbortSignal,
  ): Promise<LocalA1Challenge>;
  complete(
    input: { sessionId: string; signature: string },
    signal: AbortSignal,
  ): Promise<LocalA1CompletionResponse>;
  cancel(sessionId: string, signal: AbortSignal): Promise<void>;
}

/** All data is projected from strict contracts. No redirects, arbitrary URL,
 * password, PKCS#12 file, private key, or provider status from the client. */
export function createLocalA1Transport(
  input: LocalA1Endpoints,
  envelopeId: string,
  fetcher: typeof fetch = fetch,
): LocalA1Transport {
  const paths = localA1EndpointsSchema.parse(input);
  async function post<T extends z.ZodType>(
    url: string,
    body: unknown,
    limit: number,
    schema: T,
    signal: AbortSignal,
  ): Promise<z.output<T>> {
    const payload = JSON.stringify(body);
    if (new TextEncoder().encode(payload).byteLength > limit)
      throw new Error("A solicitação A1 excede o limite permitido.");
    const response = await fetcher(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: payload,
      signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
      credentials: "same-origin",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
    // Never expose arbitrary response text, including reflected secrets.
    if (
      !response.ok ||
      response.headers.get("content-type")?.split(";")[0]?.trim() !==
        "application/json"
    )
      throw new Error("Não foi possível concluir a solicitação A1.");
    const bytes = await readLimitedBody(response, LOCAL_A1_RESPONSE_MAX_BYTES);
    if (!bytes) throw new Error("Resposta A1 inválida.");
    return schema.parse(
      JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
    );
  }
  return {
    start(submission, certificates, signal) {
      return post(
        paths.startUrl,
        localA1StartSchema.parse({ submission, certificates }),
        LOCAL_A1_START_MAX_BYTES,
        localA1ChallengeSchema,
        signal,
      );
    },
    async complete(input, signal) {
      const result = await post(
        paths.completeUrl,
        localA1CompleteSchema.parse(input),
        LOCAL_A1_COMPLETE_MAX_BYTES,
        localA1CompletionResponseSchema,
        signal,
      );
      if (
        result.envelopeId !== envelopeId ||
        result.redirectPath !== paths.donePath
      )
        throw new Error("Resposta A1 inválida.");
      return result;
    },
    async cancel(sessionId, signal) {
      await post(
        paths.cancelUrl,
        localA1CancelSchema.parse({ sessionId }),
        LOCAL_A1_CANCEL_MAX_BYTES,
        localA1CancelResponseSchema,
        signal,
      );
    },
  };
}
