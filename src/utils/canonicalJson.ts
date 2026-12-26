export type CanonicalJsonErrorCode =
  | 'REFUSED_INVALID_JSON'
  | 'REFUSED_DUPLICATE_JSON_KEY'
  | 'REFUSED_NON_FINITE_NUMBER'
  | 'REFUSED_UNSUPPORTED_VALUE'
  | 'REFUSED_CYCLIC_JSON';

async function sha256Utf8Hex(text: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error(
      'Web Crypto API (crypto.subtle) is unavailable in this context. Open over HTTPS or localhost.'
    );
  }
  const encoded = new TextEncoder().encode(text);
  const copy = new Uint8Array(encoded.byteLength);
  copy.set(encoded);
  const hashBuffer = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export class CanonicalJsonError extends Error {
  readonly code: CanonicalJsonErrorCode;

  constructor(code: CanonicalJsonErrorCode, message: string) {
    super(message);
    this.name = 'CanonicalJsonError';
    this.code = code;
  }
}

/**
 * Recursive-descent strict RFC 8259 JSON parser (fail-closed):
 * - Rejects NaN, Infinity, -Infinity literals and numeric overflows to +/-Infinity
 * - Rejects duplicate object keys at ANY nesting depth
 * - Rejects comments, trailing commas, and trailing non-whitespace tokens
 */
export function parseStrictJsonFailClosed(rawText: string): unknown {
  if (typeof rawText !== 'string') {
    throw new CanonicalJsonError('REFUSED_INVALID_JSON', 'JSON input must be a string.');
  }

  let pos = 0;
  const len = rawText.length;

  const skipWs = (): void => {
    while (pos < len) {
      const ch = rawText.charCodeAt(pos);
      if (ch === 0x20 || ch === 0x09 || ch === 0x0a || ch === 0x0d) {
        pos++;
      } else {
        break;
      }
    }
  };

  const parseString = (): string => {
    if (rawText[pos] !== '"') {
      throw new CanonicalJsonError('REFUSED_INVALID_JSON', `Expected '"' at position ${pos}.`);
    }
    const start = pos;
    pos++;
    while (pos < len) {
      const ch = rawText.charCodeAt(pos);
      if (ch === 0x22) {
        // closing quote
        pos++;
        try {
          return JSON.parse(rawText.slice(start, pos)) as string;
        } catch {
          throw new CanonicalJsonError('REFUSED_INVALID_JSON', `Invalid JSON string at position ${start}.`);
        }
      }
      if (ch === 0x5c) {
        // backslash escape
        pos++;
        if (pos >= len) {
          throw new CanonicalJsonError('REFUSED_INVALID_JSON', 'Unterminated string escape.');
        }
        const esc = rawText[pos];
        if (esc === 'u') {
          const hex = rawText.slice(pos + 1, pos + 5);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
            throw new CanonicalJsonError('REFUSED_INVALID_JSON', `Invalid \\u escape at position ${pos}.`);
          }
          pos += 5;
        } else if ('"\\/bfnrt'.includes(esc)) {
          pos++;
        } else {
          throw new CanonicalJsonError('REFUSED_INVALID_JSON', `Invalid escape \\${esc} at position ${pos}.`);
        }
        continue;
      }
      if (ch < 0x20) {
        throw new CanonicalJsonError(
          'REFUSED_INVALID_JSON',
          `Unescaped control character in string at position ${pos}.`
        );
      }
      pos++;
    }
    throw new CanonicalJsonError('REFUSED_INVALID_JSON', `Unterminated JSON string starting at ${start}.`);
  };

  const parseNumber = (): number => {
    const start = pos;
    if (rawText[pos] === '-') {
      pos++;
      if (rawText.startsWith('Infinity', pos)) {
        throw new CanonicalJsonError(
          'REFUSED_NON_FINITE_NUMBER',
          `Non-finite literal -Infinity refused fail-closed at position ${start}.`
        );
      }
    }
    if (pos >= len) {
      throw new CanonicalJsonError('REFUSED_INVALID_JSON', `Invalid number at position ${start}.`);
    }
    if (rawText[pos] === '0') {
      pos++;
      if (pos < len && rawText[pos] >= '0' && rawText[pos] <= '9') {
        throw new CanonicalJsonError('REFUSED_INVALID_JSON', `Leading zero in number at position ${start}.`);
      }
    } else if (rawText[pos] >= '1' && rawText[pos] <= '9') {
      pos++;
      while (pos < len && rawText[pos] >= '0' && rawText[pos] <= '9') pos++;
    } else {
      throw new CanonicalJsonError('REFUSED_INVALID_JSON', `Invalid number at position ${start}.`);
    }

    if (pos < len && rawText[pos] === '.') {
      pos++;
      if (pos >= len || rawText[pos] < '0' || rawText[pos] > '9') {
        throw new CanonicalJsonError('REFUSED_INVALID_JSON', `Invalid fraction at position ${pos}.`);
      }
      while (pos < len && rawText[pos] >= '0' && rawText[pos] <= '9') pos++;
    }

    if (pos < len && (rawText[pos] === 'e' || rawText[pos] === 'E')) {
      pos++;
      if (pos < len && (rawText[pos] === '+' || rawText[pos] === '-')) pos++;
      if (pos >= len || rawText[pos] < '0' || rawText[pos] > '9') {
        throw new CanonicalJsonError('REFUSED_INVALID_JSON', `Invalid exponent at position ${pos}.`);
      }
      while (pos < len && rawText[pos] >= '0' && rawText[pos] <= '9') pos++;
    }

    const token = rawText.slice(start, pos);
    const num = Number(token);
    if (!Number.isFinite(num)) {
      throw new CanonicalJsonError(
        'REFUSED_NON_FINITE_NUMBER',
        `Non-finite number "${token}" refused fail-closed before hashing.`
      );
    }
    return Object.is(num, -0) ? 0 : num;
  };

  const parseValue = (pathLabel: string): unknown => {
    skipWs();
    if (pos >= len) {
      throw new CanonicalJsonError('REFUSED_INVALID_JSON', 'Unexpected end of JSON input.');
    }

    const ch = rawText[pos];
    if (ch === '{') return parseObject(pathLabel);
    if (ch === '[') return parseArray(pathLabel);
    if (ch === '"') return parseString();
    if (ch === '-' || (ch >= '0' && ch <= '9')) return parseNumber();

    if (rawText.startsWith('true', pos)) {
      pos += 4;
      return true;
    }
    if (rawText.startsWith('false', pos)) {
      pos += 5;
      return false;
    }
    if (rawText.startsWith('null', pos)) {
      pos += 4;
      return null;
    }
    if (rawText.startsWith('NaN', pos)) {
      throw new CanonicalJsonError(
        'REFUSED_NON_FINITE_NUMBER',
        `Non-finite literal NaN refused fail-closed at ${pathLabel}.`
      );
    }
    if (rawText.startsWith('Infinity', pos) || rawText.startsWith('+Infinity', pos)) {
      throw new CanonicalJsonError(
        'REFUSED_NON_FINITE_NUMBER',
        `Non-finite literal Infinity refused fail-closed at ${pathLabel}.`
      );
    }

    throw new CanonicalJsonError(
      'REFUSED_INVALID_JSON',
      `Unexpected token "${rawText.slice(pos, pos + 12)}" at position ${pos}.`
    );
  };

  const parseArray = (pathLabel: string): unknown[] => {
    pos++; // skip '['
    skipWs();
    const out: unknown[] = [];
    if (pos < len && rawText[pos] === ']') {
      pos++;
      return out;
    }
    let idx = 0;
    while (pos < len) {
      out.push(parseValue(`${pathLabel}[${idx}]`));
      idx++;
      skipWs();
      if (rawText[pos] === ',') {
        pos++;
        continue;
      }
      if (rawText[pos] === ']') {
        pos++;
        return out;
      }
      throw new CanonicalJsonError('REFUSED_INVALID_JSON', `Expected ',' or ']' at position ${pos}.`);
    }
    throw new CanonicalJsonError('REFUSED_INVALID_JSON', 'Unterminated JSON array.');
  };

  const parseObject = (pathLabel: string): Record<string, unknown> => {
    pos++; // skip '{'
    skipWs();
    const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    const seenKeys = new Set<string>();
    if (pos < len && rawText[pos] === '}') {
      pos++;
      return Object.assign({}, out);
    }
    while (pos < len) {
      skipWs();
      const key = parseString();
      if (seenKeys.has(key)) {
        throw new CanonicalJsonError(
          'REFUSED_DUPLICATE_JSON_KEY',
          `Duplicate JSON key "${key}" detected at ${pathLabel} — refused fail-closed before hashing.`
        );
      }
      seenKeys.add(key);
      skipWs();
      if (rawText[pos] !== ':') {
        throw new CanonicalJsonError('REFUSED_INVALID_JSON', `Expected ':' after key "${key}" at position ${pos}.`);
      }
      pos++;
      const childPath = pathLabel === '$' ? `$.${key}` : `${pathLabel}.${key}`;
      out[key] = parseValue(childPath);
      skipWs();
      if (rawText[pos] === ',') {
        pos++;
        continue;
      }
      if (rawText[pos] === '}') {
        pos++;
        return Object.assign({}, out);
      }
      throw new CanonicalJsonError('REFUSED_INVALID_JSON', `Expected ',' or '}' at position ${pos}.`);
    }
    throw new CanonicalJsonError('REFUSED_INVALID_JSON', 'Unterminated JSON object.');
  };

  const parsed = parseValue('$');
  skipWs();
  if (pos !== len) {
    throw new CanonicalJsonError(
      'REFUSED_INVALID_JSON',
      `Unexpected trailing content at position ${pos}.`
    );
  }
  return parsed;
}

/**
 * RFC 8785 (JCS — JSON Canonicalization Scheme) deterministic serializer.
 * - Rejects NaN, Infinity, -Infinity, cyclic references, BigInt, functions, symbols fail-closed.
 * - Sorts object property names strictly by UTF-16 code unit order (RFC 8785 §3.2.3).
 * - Formats IEEE 754 numbers via ECMAScript Number::toString with -0 -> "0" (RFC 8785 §3.2.2.3).
 */
export function canonicalizeJsonRFC8785(value: unknown): string {
  const activeStack = new Set<object>();

  const serialize = (val: unknown, pathLabel: string): string => {
    if (val === null) return 'null';
    const t = typeof val;
    if (t === 'boolean') return val ? 'true' : 'false';
    if (t === 'number') {
      const n = val as number;
      if (!Number.isFinite(n)) {
        throw new CanonicalJsonError(
          'REFUSED_NON_FINITE_NUMBER',
          `Non-finite number (${String(n)}) refused fail-closed at ${pathLabel}.`
        );
      }
      return Object.is(n, -0) ? '0' : JSON.stringify(n);
    }
    if (t === 'string') {
      return JSON.stringify(val);
    }
    if (t !== 'object') {
      throw new CanonicalJsonError(
        'REFUSED_UNSUPPORTED_VALUE',
        `Unsupported value type "${t}" at ${pathLabel}.`
      );
    }

    const obj = val as object;
    if (activeStack.has(obj)) {
      throw new CanonicalJsonError('REFUSED_CYCLIC_JSON', `Cyclic object reference at ${pathLabel}.`);
    }
    activeStack.add(obj);
    try {
      if (Array.isArray(val)) {
        const parts: string[] = [];
        for (let i = 0; i < val.length; i++) {
          const item = val[i];
          if (item === undefined) {
            throw new CanonicalJsonError(
              'REFUSED_UNSUPPORTED_VALUE',
              `Undefined array element refused at ${pathLabel}[${i}].`
            );
          }
          parts.push(serialize(item, `${pathLabel}[${i}]`));
        }
        return `[${parts.join(',')}]`;
      }

      const rec = val as Record<string, unknown>;
      // RFC 8785 §3.2.3: sort strictly by UTF-16 code units
      const keys = Object.keys(rec).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      const pairs: string[] = [];
      for (const key of keys) {
        const propVal = rec[key];
        if (propVal === undefined) continue;
        pairs.push(`${JSON.stringify(key)}:${serialize(propVal, `${pathLabel}.${key}`)}`);
      }
      return `{${pairs.join(',')}}`;
    } finally {
      activeStack.delete(obj);
    }
  };

  return serialize(value, '$');
}

export async function canonicalSha256RFC8785(value: unknown): Promise<{
  canonical: string;
  sha256: string;
}> {
  const canonical = canonicalizeJsonRFC8785(value);
  const sha256 = await sha256Utf8Hex(canonical);
  return { canonical, sha256 };
}

export async function parseAndHashStrictJsonRFC8785(rawText: string): Promise<{
  parsed: unknown;
  canonical: string;
  sha256: string;
}> {
  const parsed = parseStrictJsonFailClosed(rawText);
  const { canonical, sha256 } = await canonicalSha256RFC8785(parsed);
  return { parsed, canonical, sha256 };
}

// =========================================================================
// Correction (2): Caller-supplied VERIFIED_FACT stripping & quarantine tag
// =========================================================================

const VERIFIED_FACT_REGEX = /\bVERIFIED_FACT\b/g;
export const STRIPPED_VERIFIED_FACT_PLACEHOLDER = '[STRIPPED_VERIFIED_FACT_REQUIRES_GATE_E3]';

export interface VerifiedFactStripResult {
  cleaned: string;
  stripped: boolean;
  count: number;
}

export function stripCallerVerifiedFact(rawText: string): VerifiedFactStripResult {
  if (typeof rawText !== 'string' || !rawText) {
    return { cleaned: rawText || '', stripped: false, count: 0 };
  }
  const matches = rawText.match(VERIFIED_FACT_REGEX);
  if (!matches || matches.length === 0) {
    return { cleaned: rawText, stripped: false, count: 0 };
  }
  return {
    cleaned: rawText.replace(VERIFIED_FACT_REGEX, STRIPPED_VERIFIED_FACT_PLACEHOLDER),
    stripped: true,
    count: matches.length,
  };
}
