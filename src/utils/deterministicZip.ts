// Pure TypeScript zero-dependency deterministic PKZIP writer (STORE method 0).
// Works identically in browser and Node.js with zero zlib/OS variance:
// - Lexicographically sorted UTF-8 entry paths
// - Fixed DOS timestamp derived deterministically from fixedSnapshotUtc
// - Fixed Unix permissions, version fields, zero OS extra fields / comments
// - Exact IEEE 802.3 CRC-32 checksums

export interface DeterministicZipEntryInput {
  path: string;
  data: Uint8Array;
  executable?: boolean;
}

export interface DeterministicZipResult {
  bytes: Uint8Array;
  entryCount: number;
  sortedPaths: string[];
  dosDate: number;
  dosTime: number;
}

const CRC32_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Converts a fixed UTC ISO timestamp into deterministic MS-DOS date/time fields.
 * Clamped to valid DOS range (1980-01-01T00:00:00Z .. 2107-12-31T23:59:58Z).
 */
export function isoUtcToFixedDosDateTime(isoUtc: string): { dosDate: number; dosTime: number } {
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid fixed_snapshot_utc for deterministic ZIP timestamp: "${isoUtc}"`);
  }
  let year = parsed.getUTCFullYear();
  let month = parsed.getUTCMonth() + 1;
  let day = parsed.getUTCDate();
  let hours = parsed.getUTCHours();
  let minutes = parsed.getUTCMinutes();
  let seconds = parsed.getUTCSeconds();

  if (year < 1980) {
    year = 1980;
    month = 1;
    day = 1;
    hours = 0;
    minutes = 0;
    seconds = 0;
  } else if (year > 2107) {
    year = 2107;
    month = 12;
    day = 31;
    hours = 23;
    minutes = 59;
    seconds = 58;
  }

  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | ((seconds >> 1) & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosDate, dosTime };
}

function assertSafeArchivePath(rawPath: string): string {
  if (typeof rawPath !== 'string' || !rawPath.trim()) {
    throw new Error('ZIP entry path must be a non-empty string.');
  }
  if (
    rawPath.startsWith('/') ||
    rawPath.includes('\\') ||
    rawPath.includes('\0') ||
    rawPath.split('/').some((seg) => !seg || seg === '.' || seg === '..')
  ) {
    throw new Error(`Unsafe ZIP entry path refused fail-closed: "${rawPath}"`);
  }
  return rawPath;
}

/**
 * Builds a bit-for-bit deterministic PKZIP archive (STORE method 0) with:
 * - UTF-8 lexicographic entry ordering
 * - Fixed DOS date/time from fixedSnapshotUtc
 * - Fixed Unix attributes (0644 regular, 0755 executable), zero extra OS fields
 */
export function buildDeterministicZip(
  entries: ReadonlyArray<DeterministicZipEntryInput>,
  fixedSnapshotUtc: string
): DeterministicZipResult {
  const { dosDate, dosTime } = isoUtcToFixedDosDateTime(fixedSnapshotUtc);
  const encoder = new TextEncoder();

  const normalized = entries.map((e) => {
    const safePath = assertSafeArchivePath(e.path);
    const nameBytes = encoder.encode(safePath);
    return {
      path: safePath,
      nameBytes,
      data: e.data,
      crc32: computeCrc32(e.data),
      executable: Boolean(e.executable),
    };
  });

  // Strict UTF-16/ASCII code-unit lexicographic ordering (locale-independent)
  normalized.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  const seen = new Set<string>();
  for (const item of normalized) {
    if (seen.has(item.path)) {
      throw new Error(`Duplicate ZIP entry path refused fail-closed: "${item.path}"`);
    }
    seen.add(item.path);
  }

  let localTotal = 0;
  let centralTotal = 0;
  for (const item of normalized) {
    localTotal += 30 + item.nameBytes.length + item.data.length;
    centralTotal += 46 + item.nameBytes.length;
  }
  const totalSize = localTotal + centralTotal + 22;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);

  const offsets: number[] = [];
  let cursor = 0;

  // 1. Local File Headers + File Data (STORE method 0)
  for (const item of normalized) {
    offsets.push(cursor);
    view.setUint32(cursor, 0x04034b50, true); // Local file header signature
    view.setUint16(cursor + 4, 20, true); // Version needed to extract (2.0)
    view.setUint16(cursor + 6, 0x0800, true); // General purpose bit flag: UTF-8 filename
    view.setUint16(cursor + 8, 0, true); // Compression method: 0 (STORE)
    view.setUint16(cursor + 10, dosTime, true);
    view.setUint16(cursor + 12, dosDate, true);
    view.setUint32(cursor + 14, item.crc32, true);
    view.setUint32(cursor + 18, item.data.length, true); // Compressed size
    view.setUint32(cursor + 22, item.data.length, true); // Uncompressed size
    view.setUint16(cursor + 26, item.nameBytes.length, true);
    view.setUint16(cursor + 28, 0, true); // Extra field length (0 — deterministic)
    cursor += 30;

    out.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;

    out.set(item.data, cursor);
    cursor += item.data.length;
  }

  const centralDirOffset = cursor;

  // 2. Central Directory File Headers
  for (let i = 0; i < normalized.length; i++) {
    const item = normalized[i];
    const unixMode = item.executable ? 0o100755 : 0o100644;
    const externalAttrs = (unixMode << 16) >>> 0;

    view.setUint32(cursor, 0x02014b50, true); // Central directory signature
    view.setUint16(cursor + 4, 0x0314, true); // Version made by: Unix (3) + PKZIP 2.0 (20)
    view.setUint16(cursor + 6, 20, true); // Version needed to extract (2.0)
    view.setUint16(cursor + 8, 0x0800, true); // UTF-8 flag
    view.setUint16(cursor + 10, 0, true); // Compression method: 0 (STORE)
    view.setUint16(cursor + 12, dosTime, true);
    view.setUint16(cursor + 14, dosDate, true);
    view.setUint32(cursor + 16, item.crc32, true);
    view.setUint32(cursor + 20, item.data.length, true);
    view.setUint32(cursor + 24, item.data.length, true);
    view.setUint16(cursor + 28, item.nameBytes.length, true);
    view.setUint16(cursor + 30, 0, true); // Extra field length
    view.setUint16(cursor + 32, 0, true); // File comment length
    view.setUint16(cursor + 34, 0, true); // Disk number start
    view.setUint16(cursor + 36, 0, true); // Internal file attributes
    view.setUint32(cursor + 38, externalAttrs, true); // External file attributes
    view.setUint32(cursor + 42, offsets[i], true); // Relative offset of local header
    cursor += 46;

    out.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;
  }

  const centralDirSize = cursor - centralDirOffset;

  // 3. End of Central Directory Record (EOCD)
  view.setUint32(cursor, 0x06054b50, true); // EOCD signature
  view.setUint16(cursor + 4, 0, true); // Number of this disk
  view.setUint16(cursor + 6, 0, true); // Disk where central directory starts
  view.setUint16(cursor + 8, normalized.length, true); // Entries on this disk
  view.setUint16(cursor + 10, normalized.length, true); // Total entries
  view.setUint32(cursor + 12, centralDirSize, true);
  view.setUint32(cursor + 16, centralDirOffset, true);
  view.setUint16(cursor + 20, 0, true); // ZIP file comment length

  return {
    bytes: out,
    entryCount: normalized.length,
    sortedPaths: normalized.map((n) => n.path),
    dosDate,
    dosTime,
  };
}
