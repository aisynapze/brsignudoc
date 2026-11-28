// Browser-only, bounded ZIP reader for Office XML. Never extracts paths.
export type ZipEntries = Map<string, () => Promise<Uint8Array>>;
export class ZipError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ZipError";
  }
}
const MAX_ARCHIVE = 20 * 1024 * 1024;
const MAX_ENTRY = 8 * 1024 * 1024;
const MAX_TOTAL = 32 * 1024 * 1024;
const MAX_ENTRIES = 512;
function invalid(): never {
  throw new ZipError("This file is not a valid or supported document archive.");
}
const crcTable = Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  return crc >>> 0;
});
function checksum(data: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of data) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255]!;
  return (crc ^ 0xffffffff) >>> 0;
}
async function inflateRaw(
  data: Uint8Array,
  expected: number,
): Promise<Uint8Array> {
  const reader = new Blob([data as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"))
    .getReader();
  const output = new Uint8Array(expected);
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (length + value.byteLength > expected) invalid();
      output.set(value, length);
      length += value.byteLength;
    }
    if (length !== expected) invalid();
    return output;
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
export function readZip(buffer: ArrayBuffer | Uint8Array): ZipEntries {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.byteLength > MAX_ARCHIVE || bytes.byteLength < 22) invalid();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (
    let offset = bytes.byteLength - 22;
    offset >= Math.max(0, bytes.byteLength - 65557);
    offset--
  ) {
    if (
      view.getUint32(offset, true) === 0x06054b50 &&
      offset + 22 + view.getUint16(offset + 20, true) === bytes.byteLength
    ) {
      end = offset;
      break;
    }
  }
  if (end < 0) invalid();
  const count = view.getUint16(end + 10, true);
  const directorySize = view.getUint32(end + 12, true),
    directoryStart = view.getUint32(end + 16, true);
  if (
    view.getUint16(end + 4, true) !== 0 ||
    view.getUint16(end + 6, true) !== 0 ||
    view.getUint16(end + 8, true) !== count ||
    count > MAX_ENTRIES ||
    directoryStart + directorySize !== end
  )
    invalid();
  const entries: ZipEntries = new Map();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let cursor = directoryStart,
    total = 0;
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > end || view.getUint32(cursor, true) !== 0x02014b50)
      invalid();
    const flags = view.getUint16(cursor + 8, true),
      method = view.getUint16(cursor + 10, true);
    const crc = view.getUint32(cursor + 16, true),
      compressed = view.getUint32(cursor + 20, true),
      size = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true),
      extra = view.getUint16(cursor + 30, true),
      comment = view.getUint16(cursor + 32, true),
      local = view.getUint32(cursor + 42, true);
    if (
      (flags & 1) !== 0 ||
      (method !== 0 && method !== 8) ||
      size > MAX_ENTRY ||
      total + size > MAX_TOTAL ||
      cursor + 46 + nameLen + extra + comment > end ||
      local + 30 > directoryStart
    )
      invalid();
    const name = decoder.decode(
      bytes.subarray(cursor + 46, cursor + 46 + nameLen),
    );
    cursor += 46 + nameLen + extra + comment;
    total += size;
    if (
      !name ||
      name.startsWith("/") ||
      name.includes("\\") ||
      name.split("/").some((part) => part === ".." || part === ".")
    )
      invalid();
    if (
      view.getUint32(local, true) !== 0x04034b50 ||
      view.getUint16(local + 6, true) !== flags ||
      view.getUint16(local + 8, true) !== method
    )
      invalid();
    const localName = view.getUint16(local + 26, true),
      localExtra = view.getUint16(local + 28, true);
    const start = local + 30 + localName + localExtra;
    if (
      start + compressed > directoryStart ||
      decoder.decode(bytes.subarray(local + 30, local + 30 + localName)) !==
        name ||
      (method === 0 && compressed !== size)
    )
      invalid();
    if (name.endsWith("/")) continue;
    if (entries.has(name)) invalid();
    let result: Promise<Uint8Array> | undefined;
    entries.set(
      name,
      () =>
        (result ??= (async () => {
          const data = bytes.subarray(start, start + compressed);
          const output =
            method === 0 ? data.slice() : await inflateRaw(data, size);
          if (checksum(output) !== crc) invalid();
          return output;
        })()),
    );
  }
  if (cursor !== end) invalid();
  return entries;
}
export async function readZipText(entries: ZipEntries, name: string) {
  const read = entries.get(name);
  return read
    ? new TextDecoder("utf-8", { fatal: true }).decode(await read())
    : null;
}
