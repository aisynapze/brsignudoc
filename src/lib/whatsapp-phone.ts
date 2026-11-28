// Brazilian mobile numbers only. Require explicit +55; no guessed country,
// ownership inference, WhatsApp lookup or bulk permission inference.
const BRAZILIAN_DDDS = new Set([
  "11",
  "12",
  "13",
  "14",
  "15",
  "16",
  "17",
  "18",
  "19",
  "21",
  "22",
  "24",
  "27",
  "28",
  "31",
  "32",
  "33",
  "34",
  "35",
  "37",
  "38",
  "41",
  "42",
  "43",
  "44",
  "45",
  "46",
  "47",
  "48",
  "49",
  "51",
  "53",
  "54",
  "55",
  "61",
  "62",
  "63",
  "64",
  "65",
  "66",
  "67",
  "68",
  "69",
  "71",
  "73",
  "74",
  "75",
  "77",
  "79",
  "81",
  "82",
  "83",
  "84",
  "85",
  "86",
  "87",
  "88",
  "89",
  "91",
  "92",
  "93",
  "94",
  "95",
  "96",
  "97",
  "98",
  "99",
]);

export function normalizeBrazilianWhatsAppPhone(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\+55[0-9 ()-]+$/.test(trimmed)) return null;
  const canonical = trimmed.replace(/[ ()-]/g, "");
  if (
    !/^\+55\d{2}9\d{8}$/.test(canonical) ||
    !BRAZILIAN_DDDS.has(canonical.slice(3, 5))
  )
    return null;
  return canonical;
}

export function maskBrazilianWhatsAppPhone(value: string): string | null {
  const canonical = normalizeBrazilianWhatsAppPhone(value);
  return canonical === null ? null : `+55 •• •••••-${canonical.slice(-4)}`;
}

export type WhatsAppPermission = {
  phone: string | null;
  optedInAt: number | null;
  source: "sender_attestation" | null;
};

export function changeWhatsAppPermission(
  previous: WhatsAppPermission,
  input: { phone?: string | null; confirmed?: boolean },
  now: number,
): WhatsAppPermission {
  const phone =
    input.phone === undefined
      ? previous.phone
      : input.phone === null || input.phone.trim() === ""
        ? null
        : normalizeBrazilianWhatsAppPhone(input.phone);
  if (input.phone && phone === null)
    throw new Error("Informe um celular brasileiro válido com +55 e DDD.");
  if (input.confirmed === true) {
    if (phone === null || !Number.isSafeInteger(now) || now <= 0) {
      throw new Error("Informe o celular antes de confirmar a permissão.");
    }
    return { phone, optedInAt: now, source: "sender_attestation" };
  }
  if (phone !== previous.phone || input.confirmed === false || phone === null) {
    return { phone, optedInAt: null, source: null };
  }
  return { ...previous };
}
