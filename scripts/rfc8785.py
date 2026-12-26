#!/usr/bin/env python3
"""
RFC 8785 (JCS — JSON Canonicalization Scheme) deterministic JSON canonicalizer
and fail-closed strict JSON parser (rejects NaN, Infinity, -Infinity, and duplicate keys).
Stdlib-only (Python 3.11+); cross-checked byte-for-byte against src/utils/canonicalJson.ts.
"""

from __future__ import annotations

import hashlib
import json
import math
import sys
from typing import Any


class StrictJsonError(ValueError):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def _reject_constant(constant: str) -> Any:
    raise StrictJsonError(
        "REFUSED_NON_FINITE_NUMBER",
        f"Non-finite JSON constant '{constant}' refused fail-closed before hashing.",
    )


def _reject_duplicate_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for key, val in pairs:
        if key in out:
            raise StrictJsonError(
                "REFUSED_DUPLICATE_JSON_KEY",
                f"Duplicate JSON key '{key}' refused fail-closed before hashing.",
            )
        out[key] = val
    return out


def parse_strict_json(raw_text: str) -> Any:
    if not isinstance(raw_text, str):
        raise StrictJsonError("REFUSED_INVALID_JSON", "JSON input must be a string.")
    try:
        parsed = json.loads(
            raw_text,
            parse_constant=_reject_constant,
            object_pairs_hook=_reject_duplicate_keys,
        )
    except StrictJsonError:
        raise
    except Exception as exc:
        raise StrictJsonError("REFUSED_INVALID_JSON", f"Invalid JSON: {exc}") from exc

    _verify_finite_tree(parsed)
    return parsed


def _verify_finite_tree(value: Any) -> None:
    if isinstance(value, bool) or value is None or isinstance(value, (str, int)):
        return
    if isinstance(value, float):
        if not math.isfinite(value):
            raise StrictJsonError(
                "REFUSED_NON_FINITE_NUMBER",
                f"Non-finite number '{value}' refused fail-closed before hashing.",
            )
        return
    if isinstance(value, list):
        for item in value:
            _verify_finite_tree(item)
        return
    if isinstance(value, dict):
        for k, v in value.items():
            if not isinstance(k, str):
                raise StrictJsonError("REFUSED_UNSUPPORTED_VALUE", "Object keys must be strings.")
            _verify_finite_tree(v)
        return
    raise StrictJsonError("REFUSED_UNSUPPORTED_VALUE", f"Unsupported type: {type(value).__name__}")


def _escape_json_string_rfc8785(s: str) -> str:
    # RFC 8785 §3.2.2.2: escape control chars U+0000..U+001F, quote, backslash; emit UTF-8 literally
    out: list[str] = ['"']
    for ch in s:
        code = ord(ch)
        if ch == '"':
            out.append('\\"')
        elif ch == "\\":
            out.append("\\\\")
        elif code == 0x08:
            out.append("\\b")
        elif code == 0x0C:
            out.append("\\f")
        elif code == 0x0A:
            out.append("\\n")
        elif code == 0x0D:
            out.append("\\r")
        elif code == 0x09:
            out.append("\\t")
        elif code < 0x20:
            out.append(f"\\u{code:04x}")
        else:
            out.append(ch)
    out.append('"')
    return "".join(out)


def _format_number_es2015(num: int | float) -> str:
    """Format finite IEEE 754 number per ECMAScript Number::toString (RFC 8785 §3.2.2.3)."""
    if isinstance(num, int) and not isinstance(num, bool):
        fval = float(num)
        if not math.isfinite(fval):
            raise StrictJsonError("REFUSED_NON_FINITE_NUMBER", "Integer overflow to non-finite IEEE 754 float.")
        # Exact integer within IEEE 754 safe range or matching float repr
        if abs(num) < 10**21 and int(fval) == num:
            return str(num)
        num = fval

    if not math.isfinite(num):
        raise StrictJsonError("REFUSED_NON_FINITE_NUMBER", f"Non-finite number '{num}' refused.")

    if num == 0.0:
        return "0"

    sign = "-" if math.copysign(1.0, num) < 0 else ""
    abs_val = abs(num)

    # Python 3.11 repr(float) produces shortest round-trip IEEE 754 decimal digits (same mantissa as V8/ES2015)
    raw = repr(abs_val)
    if "e" in raw or "E" in raw:
        mantissa_str, exp_str = raw.lower().split("e")
        exp_val = int(exp_str)
    else:
        mantissa_str = raw
        exp_val = 0

    if "." in mantissa_str:
        int_part, frac_part = mantissa_str.split(".")
        combined = int_part + frac_part
        n = len(int_part) + exp_val
    else:
        combined = mantissa_str
        n = len(mantissa_str) + exp_val

    # Strip leading zeros (e.g. "000123" from "0.00123") and adjust n
    stripped_leading = combined.lstrip("0")
    leading_removed = len(combined) - len(stripped_leading)
    n -= leading_removed
    digits = stripped_leading.rstrip("0")
    if not digits:
        return "0"
    k = len(digits)

    # ECMAScript Number::toString §7.1.12.1
    if k <= n <= 21:
        return f"{sign}{digits}{'0' * (n - k)}"
    if 0 < n <= 21:
        return f"{sign}{digits[:n]}.{digits[n:]}"
    if -6 < n <= 0:
        return f"{sign}0.{'0' * (-n)}{digits}"

    exponent = n - 1
    exp_sign = "+" if exponent >= 0 else "-"
    if k == 1:
        return f"{sign}{digits}e{exp_sign}{abs(exponent)}"
    return f"{sign}{digits[0]}.{digits[1:]}e{exp_sign}{abs(exponent)}"


def canonicalize_rfc8785(value: Any) -> str:
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return _format_number_es2015(value)
    if isinstance(value, str):
        return _escape_json_string_rfc8785(value)
    if isinstance(value, list):
        return "[" + ",".join(canonicalize_rfc8785(item) for item in value) + "]"
    if isinstance(value, dict):
        # RFC 8785 §3.2.3: sort object keys strictly by UTF-16 code units
        sorted_keys = sorted(value.keys(), key=lambda k: k.encode("utf-16-be"))
        parts = [
            f"{_escape_json_string_rfc8785(k)}:{canonicalize_rfc8785(value[k])}"
            for k in sorted_keys
        ]
        return "{" + ",".join(parts) + "}"
    raise StrictJsonError("REFUSED_UNSUPPORTED_VALUE", f"Unsupported type: {type(value).__name__}")


def canonical_sha256_rfc8785(raw_text: str) -> dict[str, str]:
    parsed = parse_strict_json(raw_text)
    canonical = canonicalize_rfc8785(parsed)
    digest = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    return {"canonical": canonical, "sha256": digest}


def main() -> int:
    raw = sys.stdin.read()
    try:
        res = canonical_sha256_rfc8785(raw)
        sys.stdout.write(json.dumps({"ok": True, **res}, ensure_ascii=False) + "\n")
        return 0
    except StrictJsonError as err:
        sys.stdout.write(
            json.dumps({"ok": False, "reason_code": err.code, "error": str(err)}, ensure_ascii=False)
            + "\n"
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
