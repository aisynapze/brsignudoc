import { randomUUID } from "node:crypto";
import {
  getDb,
  queryOne,
  queryMany,
  withTransaction,
  type DbExecutor,
  type DbPool,
} from "./db/connection.ts";
import {
  emptyReceiptState,
  isWhatsAppMessageId,
  mergeWhatsAppReceipt,
  projectWhatsAppStatus,
  validateWhatsAppReceipt,
  MAX_WHATSAPP_RECEIPTS_PER_BATCH,
  type WhatsAppAccount,
  type WhatsAppOutcome,
  type WhatsAppReceipt,
  type WhatsAppReceiptState,
} from "./services/whatsapp-receipts.ts";
import type { WhatsAppSendResult } from "./services/whatsapp.ts";
import {
  WHATSAPP_HISTORY_LIMIT,
  type WhatsAppRecipientHistory,
  type WhatsAppInvitationPurpose,
} from "./whatsapp-status-view.ts";

export type WhatsAppPurpose = WhatsAppInvitationPurpose;
export type EarlyReceiptPolicy = { ttlSeconds: number; maxUnmatched: number };
type Attempt = {
  id: string;
  signerId: string;
  purpose: WhatsAppPurpose;
  attemptedAt: number;
  updatedAt: number;
  outcome: WhatsAppOutcome;
  finalized: boolean;
  reasonCode: string | null;
};
type Correlation = WhatsAppReceiptState & {
  attemptId: string | null;
  expiresAt: number | null;
};
export type WhatsAppAttemptView = Attempt &
  WhatsAppReceiptState & {
    providerMessageId: string | null;
    status: ReturnType<typeof projectWhatsAppStatus>;
  };

const accountValues = (account: WhatsAppAccount) => [
  account.wabaId,
  account.phoneNumberId,
];
const nowSeconds = () => Math.floor(Date.now() / 1000);

function validateAccount(account: WhatsAppAccount) {
  if (
    !/^\d{1,32}$/.test(account.wabaId) ||
    !/^\d{1,32}$/.test(account.phoneNumberId)
  ) {
    throw new Error("Invalid WhatsApp account");
  }
}

function validateTime(now: number) {
  if (!Number.isSafeInteger(now) || now <= 0)
    throw new Error("Invalid receipt clock");
}

function validatePolicy(policy: EarlyReceiptPolicy) {
  // Safety ceilings, not approved production retention defaults.
  if (
    !Number.isSafeInteger(policy.ttlSeconds) ||
    policy.ttlSeconds < 1 ||
    policy.ttlSeconds > 604800 ||
    !Number.isSafeInteger(policy.maxUnmatched) ||
    policy.maxUnmatched < 1 ||
    policy.maxUnmatched > 100000
  ) {
    throw new Error("Invalid early receipt policy");
  }
}

// Account-scoped transaction lock makes the bounded staging quota and
// callback/acceptance handoff atomic. No lock is held across network I/O.
// Hash collisions only serialize unrelated accounts, never change ownership.
async function lockAccount(account: WhatsAppAccount, tx: DbExecutor) {
  await tx.query("select pg_advisory_xact_lock(hashtext($1), hashtext($2))", [
    "brsignudoc:whatsapp:" + account.wabaId,
    account.phoneNumberId,
  ]);
}

async function getCorrelation(
  account: WhatsAppAccount,
  id: string,
  tx: DbExecutor,
) {
  return queryOne<Correlation>(
    tx,
    `
    select attempt_id as "attemptId", expires_at as "expiresAt",
      sent_at as "sentAt", delivered_at as "deliveredAt", read_at as "readAt",
      failed_at as "failedAt", failure_code as "failureCode"
    from whatsapp_receipt_correlations
    where waba_id = $1 and phone_number_id = $2 and provider_message_id = $3
    for update
  `,
    [...accountValues(account), id],
  );
}

export async function beginWhatsAppAttempt(
  input: {
    signerId: string;
    purpose: WhatsAppPurpose;
    account: WhatsAppAccount;
  },
  database: DbExecutor = getDb(),
  now = nowSeconds(),
): Promise<string> {
  validateAccount(input.account);
  validateTime(now);
  const id = randomUUID();
  // No implicit retries: a new attempt must be explicitly authorized by
  // the existing invitation/reminder lifecycle before invoking this helper.
  const inserted = await database.query(
    `
    insert into whatsapp_invitation_attempts
      (id, signer_id, purpose, waba_id, phone_number_id, attempted_at, updated_at, outcome, recipient_revision)
    select $1,id,$3,$4,$5,$6,$6,'unknown',whatsapp_recipient_revision from signers where id=$2
  `,
    [id, input.signerId, input.purpose, ...accountValues(input.account), now],
  );
  if (inserted.rowCount !== 1) throw new Error("Signer unavailable");
  return id;
}

/** Claim the exact current link once, before network I/O. Caller holds
 * the envelope and signer locks; an unknown outcome cannot be retried. */
export async function claimWhatsAppDispatch(
  input: {
    signerId: string;
    purpose: WhatsAppPurpose;
    account: WhatsAppAccount;
    dispatchKey: string;
  },
  tx: DbExecutor,
  now = nowSeconds(),
): Promise<string | null> {
  validateAccount(input.account);
  validateTime(now);
  if (!/^[a-f0-9]{64}$/.test(input.dispatchKey))
    throw new Error("Invalid WhatsApp dispatch key");
  const id = randomUUID();
  const inserted = await tx.query(
    `
    insert into whatsapp_invitation_attempts
      (id,signer_id,purpose,waba_id,phone_number_id,attempted_at,updated_at,outcome,recipient_revision,dispatch_key)
    select $1,id,$3,$4,$5,$6,$6,'unknown',whatsapp_recipient_revision,$7 from signers where id=$2
    on conflict (signer_id,dispatch_key) where dispatch_key is not null do nothing
  `,
    [
      id,
      input.signerId,
      input.purpose,
      ...accountValues(input.account),
      now,
      input.dispatchKey,
    ],
  );
  return inserted.rowCount === 1 ? id : null;
}

export async function finishWhatsAppAttempt(
  account: WhatsAppAccount,
  attemptId: string,
  result: WhatsAppSendResult,
  database: DbPool = getDb(),
  now = nowSeconds(),
): Promise<void> {
  validateAccount(account);
  validateTime(now);
  if (
    result.outcome === "accepted"
      ? !isWhatsAppMessageId(result.messageId)
      : (result.outcome !== "failed" && result.outcome !== "unknown") ||
        !/^[a-z0-9_]{1,64}$/.test(result.reasonCode)
  ) {
    throw new Error("Invalid WhatsApp attempt result");
  }
  await withTransaction(async (tx) => {
    await lockAccount(account, tx);
    const attempt = await queryOne<{
      finalized: boolean;
      outcome: WhatsAppOutcome;
      reasonCode: string | null;
    }>(
      tx,
      `
      select finalized, outcome, reason_code as "reasonCode"
      from whatsapp_invitation_attempts
      where id = $1 and waba_id = $2 and phone_number_id = $3
      for update
    `,
      [attemptId, ...accountValues(account)],
    );
    // A concurrently erased signer must never be recreated.
    if (!attempt) return;
    if (attempt.finalized) {
      if (
        attempt.outcome !== result.outcome ||
        attempt.reasonCode !==
          (result.outcome === "accepted" ? null : result.reasonCode)
      ) {
        throw new Error("Conflicting attempt result");
      }
      if (result.outcome === "accepted") {
        const existing = await getCorrelation(account, result.messageId, tx);
        if (existing?.attemptId !== attemptId)
          throw new Error("Conflicting attempt correlation");
      }
      return;
    }
    if (result.outcome === "accepted") {
      // Expired unmatched data is never revived, even before the daily sweep.
      await tx.query(
        `
        delete from whatsapp_receipt_correlations
        where waba_id=$1 and phone_number_id=$2 and provider_message_id=$3
          and attempt_id is null and expires_at <= $4
      `,
        [...accountValues(account), result.messageId, now],
      );
      const attached = await tx.query(
        `
        insert into whatsapp_receipt_correlations
          (waba_id, phone_number_id, provider_message_id, attempt_id, first_seen_at)
        values ($1,$2,$3,$4,$5)
        on conflict (waba_id, phone_number_id, provider_message_id) do update
          set attempt_id=excluded.attempt_id, expires_at=null
          where whatsapp_receipt_correlations.attempt_id is null
             or whatsapp_receipt_correlations.attempt_id=excluded.attempt_id
      `,
        [...accountValues(account), result.messageId, attemptId, now],
      );
      if (attached.rowCount !== 1)
        throw new Error("Provider message already correlated");
    }
    await tx.query(
      `
      update whatsapp_invitation_attempts
      set outcome=$2, reason_code=$3, finalized=true, updated_at=greatest(updated_at,$4)
      where id=$1
    `,
      [
        attemptId,
        result.outcome,
        result.outcome === "accepted" ? null : result.reasonCode,
        now,
      ],
    );
  }, database);
}

/** Only call with authenticated, scoped receipts. A batch commits or rolls back. */
export async function persistWhatsAppReceipts(
  account: WhatsAppAccount,
  receipts: readonly WhatsAppReceipt[],
  policy: EarlyReceiptPolicy,
  database: DbPool = getDb(),
  now = nowSeconds(),
): Promise<void> {
  validateAccount(account);
  validatePolicy(policy);
  validateTime(now);
  if (receipts.length === 0) return;
  if (receipts.length > MAX_WHATSAPP_RECEIPTS_PER_BATCH)
    throw new Error("Receipt batch too large");
  for (const receipt of receipts) validateWhatsAppReceipt(receipt);
  await withTransaction(async (tx) => {
    await lockAccount(account, tx);
    await tx.query(
      `
      delete from whatsapp_receipt_correlations
      where waba_id=$1 and phone_number_id=$2 and attempt_id is null and expires_at <= $3
    `,
      [...accountValues(account), now],
    );
    for (const receipt of receipts) {
      const current = await getCorrelation(account, receipt.messageId, tx);
      if (!current) {
        const count = await queryOne<{ count: number }>(
          tx,
          `
          select count(*) as count from whatsapp_receipt_correlations
          where waba_id=$1 and phone_number_id=$2 and attempt_id is null
        `,
          accountValues(account),
        );
        // Do not silently acknowledge a receipt which could not be retained.
        if ((count?.count ?? 0) >= policy.maxUnmatched)
          throw new Error("Early receipt capacity reached");
        await tx.query(
          `
          insert into whatsapp_receipt_correlations
            (waba_id,phone_number_id,provider_message_id,first_seen_at,expires_at)
          values ($1,$2,$3,$4,$5)
        `,
          [
            ...accountValues(account),
            receipt.messageId,
            now,
            now + policy.ttlSeconds,
          ],
        );
      }
      const previous = current ?? emptyReceiptState;
      const merged = mergeWhatsAppReceipt(previous, receipt);
      if (
        current &&
        merged.sentAt === previous.sentAt &&
        merged.deliveredAt === previous.deliveredAt &&
        merged.readAt === previous.readAt &&
        merged.failedAt === previous.failedAt &&
        merged.failureCode === previous.failureCode
      )
        continue;
      await tx.query(
        `
        update whatsapp_receipt_correlations set sent_at=$4, delivered_at=$5,
          read_at=$6, failed_at=$7, failure_code=$8
        where waba_id=$1 and phone_number_id=$2 and provider_message_id=$3
      `,
        [
          ...accountValues(account),
          receipt.messageId,
          merged.sentAt,
          merged.deliveredAt,
          merged.readAt,
          merged.failedAt,
          merged.failureCode,
        ],
      );
      if (current?.attemptId) {
        await tx.query(
          "update whatsapp_invitation_attempts set updated_at=greatest(updated_at,$2) where id=$1",
          [current.attemptId, now],
        );
      }
    }
  }, database);
}

type AttemptRow = Omit<WhatsAppAttemptView, "status">;
const projection = `
  a.id, a.signer_id as "signerId", a.purpose, a.attempted_at as "attemptedAt",
  a.updated_at as "updatedAt", a.outcome, a.finalized, a.reason_code as "reasonCode",
  c.provider_message_id as "providerMessageId", c.sent_at as "sentAt",
  c.delivered_at as "deliveredAt", c.read_at as "readAt", c.failed_at as "failedAt",
  c.failure_code as "failureCode"
`;

export async function listLatestWhatsAppAttemptsForOwner(
  userId: string,
  envelopeId: string,
  database: DbExecutor = getDb(),
): Promise<WhatsAppAttemptView[]> {
  const rows = await queryMany<AttemptRow>(
    database,
    `
    select distinct on (a.signer_id) ${projection}
    from whatsapp_invitation_attempts a
    join signers s on s.id=a.signer_id
    join envelopes e on e.id=s.envelope_id
    left join whatsapp_receipt_correlations c on c.attempt_id=a.id
    where e.id=$1 and e.user_id=$2
      and a.recipient_revision=s.whatsapp_recipient_revision
    order by a.signer_id, a.attempted_at desc, a.dispatch_order desc
  `,
    [envelopeId, userId],
  );
  return rows.map((row) => ({
    ...row,
    status: projectWhatsAppStatus(row.outcome, row),
  }));
}

export async function deleteExpiredWhatsAppReceipts(
  database: DbExecutor = getDb(),
  now = nowSeconds(),
): Promise<number> {
  validateTime(now);
  const result = await database.query(
    "delete from whatsapp_receipt_correlations where attempt_id is null and expires_at <= $1",
    [now],
  );
  return result.rowCount ?? 0;
}

/** Owner-only, bounded operational history. The SQL projection itself
 * excludes provider/account IDs, raw phones, dispatch keys and reason codes.
 * Corrected or opted-out recipient revisions are not visible.
 */
export async function listWhatsAppHistoryForOwner(
  userId: string,
  envelopeId: string,
  database: DbExecutor = getDb(),
): Promise<WhatsAppRecipientHistory[]> {
  type Row = WhatsAppReceiptState & {
    signerId: string;
    purpose: WhatsAppPurpose;
    attemptedAt: number;
    outcome: WhatsAppOutcome;
    finalized: boolean;
    rank: number;
  };
  const rows = await queryMany<Row>(
    database,
    `
    select ranked.* from (
      select a.signer_id as "signerId", a.purpose, a.attempted_at as "attemptedAt", a.outcome, a.finalized,
        c.sent_at as "sentAt", c.delivered_at as "deliveredAt", c.read_at as "readAt",
        c.failed_at as "failedAt", null::text as "failureCode",
        row_number() over(partition by a.signer_id order by a.attempted_at desc,a.dispatch_order desc) as rank
      from whatsapp_invitation_attempts a
      join signers s on s.id=a.signer_id
      join envelopes e on e.id=s.envelope_id
      left join whatsapp_receipt_correlations c on c.attempt_id=a.id
      where e.id=$1 and e.user_id=$2 and a.recipient_revision=s.whatsapp_recipient_revision
    ) ranked where rank <= $3 order by "signerId",rank
  `,
    [envelopeId, userId, WHATSAPP_HISTORY_LIMIT + 1],
  );
  const history = new Map<string, WhatsAppRecipientHistory>();
  for (const row of rows) {
    const current = history.get(row.signerId) ?? {
      signerId: row.signerId,
      attempts: [],
      hasMore: false,
    };
    history.set(row.signerId, current);
    if (row.rank > WHATSAPP_HISTORY_LIMIT) {
      current.hasMore = true;
      continue;
    }
    current.attempts.push({
      signerId: row.signerId,
      purpose: row.purpose,
      attemptedAt: row.attemptedAt,
      status: projectWhatsAppStatus(row.outcome, row),
      finalized: row.finalized,
      sentAt: row.sentAt,
      deliveredAt: row.deliveredAt,
      readAt: row.readAt,
      failedAt: row.failedAt,
    });
  }
  return [...history.values()];
}
