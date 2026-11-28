import { LocalA1Client } from "./local-a1-client.ts";
import type { LocalA1Transport } from "./local-a1-transport.ts";
import type { LocalA1Submission } from "../local-a1-session-contract.ts";
import type {
  LocalA1Challenge,
  LocalA1CompletionResponse,
} from "../local-a1-contract.ts";

export type LocalA1FlowState =
  | {
      stage:
        | "idle"
        | "opening"
        | "preparing"
        | "signing"
        | "submitting"
        | "cancelled"
        | "error"
        | "uncertain";
    }
  | { stage: "ready"; expiresAt: number }
  | { stage: "complete"; result: LocalA1CompletionResponse };
type LocalWorker = Pick<LocalA1Client, "open" | "sign" | "close">;

export class LocalA1Flow {
  private state: LocalA1FlowState = { stage: "idle" };
  private attempt: AbortController | null = null;
  private worker: LocalWorker | null = null;
  private challenge: LocalA1Challenge | null = null;
  private expiry: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;
  private readonly transport: LocalA1Transport;
  private readonly publish: (state: LocalA1FlowState) => void;
  private readonly makeWorker: () => LocalWorker;
  constructor(
    transport: LocalA1Transport,
    publish: (state: LocalA1FlowState) => void,
    makeWorker: () => LocalWorker = () => new LocalA1Client(),
  ) {
    this.transport = transport;
    this.publish = publish;
    this.makeWorker = makeWorker;
  }
  private set(state: LocalA1FlowState) {
    this.state = state;
    if (!this.disposed) this.publish(state);
  }
  private current(attempt: AbortController) {
    return (
      !this.disposed && this.attempt === attempt && !attempt.signal.aborted
    );
  }
  private release() {
    this.attempt?.abort();
    this.attempt = null;
    this.worker?.close();
    this.worker = null;
    this.challenge = null;
    if (this.expiry !== null) {
      clearTimeout(this.expiry);
      this.expiry = null;
    }
  }
  private cancelRemote(challenge: LocalA1Challenge | null) {
    // A known pending session may be cancelled; an unknown start response
    // must expire server-side. Never cancel/replay a submitted signature.
    if (challenge)
      void this.transport
        .cancel(challenge.sessionId, AbortSignal.timeout(5000))
        .catch(() => undefined);
  }
  async prepare(file: File, password: string, submission: LocalA1Submission) {
    if (
      this.disposed ||
      !["idle", "error", "cancelled"].includes(this.state.stage)
    )
      return;
    const attempt = new AbortController();
    this.attempt = attempt;
    this.set({ stage: "opening" });
    try {
      this.worker = this.makeWorker();
      const opening = this.worker.open(file, password);
      password = "";
      const chain = await opening;
      if (!this.current(attempt)) return;
      this.set({ stage: "preparing" });
      const challenge = await this.transport.start(
        submission,
        chain,
        attempt.signal,
      );
      if (!this.current(attempt)) {
        this.cancelRemote(challenge);
        return;
      }
      this.challenge = challenge;
      const remaining = challenge.expiresAt * 1000 - Date.now();
      if (remaining <= 0 || remaining > 10 * 60 * 1000) throw new Error();
      this.expiry = setTimeout(() => {
        if (this.current(attempt) && this.state.stage === "ready") {
          this.cancel();
          this.set({ stage: "error" });
        }
      }, remaining);
      this.set({ stage: "ready", expiresAt: challenge.expiresAt });
    } catch {
      if (this.current(attempt)) {
        const pending = this.challenge;
        this.release();
        this.cancelRemote(pending);
        this.set({ stage: "error" });
      }
    } finally {
      password = "";
    }
  }
  async confirm() {
    const attempt = this.attempt,
      worker = this.worker,
      challenge = this.challenge;
    if (
      this.state.stage !== "ready" ||
      !attempt ||
      !worker ||
      !challenge ||
      !this.current(attempt)
    )
      return;
    if (challenge.expiresAt * 1000 <= Date.now()) {
      this.cancel();
      this.set({ stage: "error" });
      return;
    }
    if (this.expiry !== null) {
      clearTimeout(this.expiry);
      this.expiry = null;
    }
    this.set({ stage: "signing" });
    let submitted = false;
    try {
      const signed = await worker.sign(challenge);
      if (!this.current(attempt)) return;
      worker.close();
      this.worker = null;
      this.set({ stage: "submitting" });
      submitted = true;
      const result = await this.transport.complete(signed, attempt.signal);
      if (!this.current(attempt)) return;
      this.release();
      this.set({ stage: "complete", result });
    } catch {
      if (this.current(attempt)) {
        this.release();
        if (!submitted) this.cancelRemote(challenge);
        // An interrupted or invalid completion response is not a failure
        // proof: signer may be committed. Require status reload, no replay.
        this.set({ stage: submitted ? "uncertain" : "error" });
      }
    }
  }
  cancel() {
    if (
      this.disposed ||
      ["submitting", "complete", "uncertain"].includes(this.state.stage)
    )
      return;
    const challenge = this.challenge;
    this.release();
    this.cancelRemote(challenge);
    this.set({ stage: "cancelled" });
  }
  dispose() {
    if (this.disposed) return;
    const challenge = this.state.stage === "submitting" ? null : this.challenge;
    this.disposed = true;
    this.release();
    this.cancelRemote(challenge);
  }
}
