import {
  prepareRevisionZero,
  prepareSignerRevision,
} from "./services/pdf-revision.ts";
import { sha256Hex } from "./services/pdf-seal.ts";
import type { StorageService } from "./services/storage.ts";
import {
  SigningMutationError,
  type PreparedSignerSubmission,
} from "./signing.ts";

function signatureFieldName(name: string, index: number): string {
  // Dots separate the parts of a field's name in a PDF form.
  return `Signature ${String(index + 1)} - ${name.replace(/\./g, " ").slice(0, 80)}`;
}

export async function prepareCertificateRevision(
  prepared: PreparedSignerSubmission,
  storageService: StorageService,
  reason: string,
) {
  const { context, submittedAt } = prepared;
  let base: Uint8Array;

  if (context.envelope.revisionKey) {
    base = (await storageService.getObject(context.envelope.revisionKey)).body;

    if (sha256Hex(base) !== context.envelope.revisionSha256) {
      throw new SigningMutationError(
        "The signed document stored for this envelope has changed. Ask the sender for help.",
        500,
      );
    }
  } else {
    const source = (
      await storageService.getObject(context.envelope.sourcePdfKey)
    ).body;

    if (sha256Hex(source) !== context.envelope.sourcePdfHash) {
      throw new SigningMutationError(
        "The stored document no longer matches the one that was sent for signing.",
        500,
      );
    }

    base = await prepareRevisionZero(source);
  }

  const signer = context.signer;
  return prepareSignerRevision(base, {
    fields: prepared.signerFields,
    images: prepared.images,
    pages: context.pages,
    signature: {
      fieldName: signatureFieldName(signer.name, prepared.signerIndex),
      name: signer.name,
      reason,
      signingTime: new Date(submittedAt * 1000),
    },
  });
}
