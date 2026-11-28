import {
  localA1ChallengeSchema,
  localA1CompleteSchema,
  localA1PublicChainSchema,
  type LocalA1Challenge,
} from "../local-a1-contract.ts";

/** Not mounted in the live signing UI. No fetch or credentials persistence.
 * Caller must terminate on unmount/navigation/cancel. A fresh worker is
 * needed for each attempt; no private key or password is returned.
 */
export class LocalA1Client {
  private worker: Worker | null;
  private rejectPending: ((error: Error) => void) | null = null;
  private state: "new" | "opening" | "opened" | "signing" | "closed" = "new";
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (!globalThis.isSecureContext)
      throw new Error("O certificado A1 exige uma conexão segura.");
    this.worker = new Worker(
      new URL("../../components/signing/local-a1.worker.ts", import.meta.url),
      { type: "module" },
    );
  }

  private exchange(
    message: unknown,
    transfer: Transferable[] = [],
  ): Promise<unknown> {
    const worker = this.worker;
    if (!worker || this.rejectPending)
      return Promise.reject(new Error("Sessão local indisponível."));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.close(), 30000);
      const finish = () => {
        clearTimeout(timer);
        this.rejectPending = null;
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
      };
      this.rejectPending = (error) => {
        finish();
        reject(error);
      };
      worker.onmessage = (event) => {
        finish();
        resolve(event.data);
      };
      worker.onerror = worker.onmessageerror = () => this.close();
      try {
        worker.postMessage(message, transfer);
      } catch {
        this.close();
      }
    });
  }

  async open(file: File, password: string): Promise<readonly string[]> {
    if (
      this.state !== "new" ||
      !/\.(pfx|p12)$/i.test(file.name) ||
      file.size < 1 ||
      file.size > 2 * 1024 * 1024 ||
      password.length > 1024
    ) {
      this.close();
      throw new Error("Selecione um certificado A1 válido.");
    }
    this.state = "opening";
    try {
      const bundle = await file.arrayBuffer();
      try {
        const result = (await this.exchange(
          { kind: "open", bundle, password },
          [bundle],
        )) as { kind?: string; certificates?: unknown };
        const parsed = localA1PublicChainSchema.safeParse(result?.certificates);
        if (result?.kind !== "opened" || !parsed.success)
          throw new Error("Não foi possível abrir o certificado A1.");
        if (!this.worker) throw new Error("Sessão local encerrada.");
        this.state = "opened";
        // A forgotten UI cannot retain the local key indefinitely.
        this.idleTimer = setTimeout(() => this.close(), 10 * 60 * 1000);
        return parsed.data;
      } finally {
        password = "";
        // Transferred buffers are detached; if transfer failed, wipe our copy.
        if (bundle.byteLength) new Uint8Array(bundle).fill(0);
      }
    } catch {
      this.close();
      throw new Error("Não foi possível abrir o certificado A1.");
    }
  }

  async sign(
    challenge: LocalA1Challenge,
  ): Promise<{ sessionId: string; signature: string }> {
    if (
      this.state !== "opened" ||
      !localA1ChallengeSchema.safeParse(challenge).success ||
      challenge.expiresAt <= Date.now() / 1000
    ) {
      this.close();
      throw new Error("Sessão de assinatura inválida ou expirada.");
    }
    this.state = "signing";
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    try {
      const result = (await this.exchange({ kind: "sign", challenge })) as {
        kind?: string;
        sessionId?: unknown;
        signature?: unknown;
      };
      const parsed = localA1CompleteSchema.safeParse({
        sessionId: result?.sessionId,
        signature: result?.signature,
      });
      if (
        !this.worker ||
        challenge.expiresAt <= Date.now() / 1000 ||
        result?.kind !== "signed" ||
        !parsed.success ||
        parsed.data.sessionId !== challenge.sessionId
      ) {
        throw new Error("Não foi possível assinar com o certificado A1.");
      }
      return parsed.data;
    } finally {
      this.close();
    }
  }

  close() {
    this.state = "closed";
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    this.rejectPending?.(new Error("Sessão local encerrada."));
    this.worker?.terminate();
    this.worker = null;
  }
}
