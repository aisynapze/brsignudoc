import {
  LocalA1Error,
  openLocalA1,
  type OpenLocalA1,
} from "../../lib/services/local-a1-crypto.ts";
import { localA1ChallengeSchema } from "../../lib/local-a1-contract.ts";

type WorkerRequest =
  | { kind: "open"; bundle: ArrayBuffer; password: string }
  | { kind: "sign"; challenge: unknown }
  | { kind: "close" };

type WorkerReply =
  | { kind: "opened"; certificates: readonly string[] }
  | { kind: "signed"; sessionId: string; signature: string }
  | { kind: "error"; code: string };

// Do not use DOM, fetch, telemetry, IndexedDB or other persistence here.
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerReply): void;
  close(): void;
};
let opened: OpenLocalA1 | undefined;
function clear() {
  opened?.close();
  opened = undefined;
}

scope.onmessage = ({ data }) => {
  try {
    if (data.kind === "close") {
      clear();
      scope.close();
      return;
    }
    if (data.kind === "open") {
      if (opened) throw new LocalA1Error("invalid_bundle");
      const bytes = new Uint8Array(data.bundle);
      try {
        opened = openLocalA1(bytes, data.password);
        scope.postMessage({
          kind: "opened",
          certificates: opened.certificates,
        });
      } finally {
        bytes.fill(0);
        data.password = "";
      }
      return;
    }
    if (data.kind === "sign") {
      const challenge = localA1ChallengeSchema.safeParse(data.challenge);
      if (
        !opened ||
        !challenge.success ||
        challenge.data.expiresAt <= Date.now() / 1000
      ) {
        throw new LocalA1Error("invalid_challenge");
      }
      const signature = opened.signAttributes(
        challenge.data.signedAttributesDer,
      );
      clear();
      scope.postMessage({
        kind: "signed",
        sessionId: challenge.data.sessionId,
        signature,
      });
      scope.close();
      return;
    }
    throw new LocalA1Error("invalid_challenge");
  } catch (error) {
    clear();
    scope.postMessage({
      kind: "error",
      code: error instanceof LocalA1Error ? error.code : "invalid_bundle",
    });
    scope.close();
  }
};
