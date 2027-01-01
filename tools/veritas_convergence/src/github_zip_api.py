"""Offline ZIP validation only. Network checkout and deployment are disabled."""
from __future__ import annotations

import hashlib
import zipfile
from pathlib import Path


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def safe_extract_zip(zip_path: Path, dest_dir: Path, strip_top_dir: bool = True) -> dict[str, str]:
    dest_resolved = dest_dir.resolve()
    dest_resolved.mkdir(parents=True, exist_ok=True)
    hashes: dict[str, str] = {}
    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            name = info.filename
            if (info.external_attr >> 16) & 0o170000 == 0o120000:
                raise ValueError(f"SYMLINK_REJECTED: {name}")
            if name.startswith(("/", "\\")) or ":" in name.split("/")[0]:
                raise ValueError(f"PATH_TRAVERSAL_REJECTED: {name}")
            parts = Path(name).parts
            if any(p == ".." for p in parts):
                raise ValueError(f"PATH_TRAVERSAL_REJECTED: {name}")
            rel_parts = parts[1:] if (strip_top_dir and len(parts) > 1) else parts
            if not rel_parts or info.is_dir():
                continue
            target = (dest_resolved / Path(*rel_parts)).resolve()
            try:
                target.relative_to(dest_resolved)
            except ValueError as exc:
                raise ValueError(f"PATH_TRAVERSAL_REJECTED: {name}") from exc
            target.parent.mkdir(parents=True, exist_ok=True)
            data = zf.read(info)
            target.write_bytes(data)
            hashes[target.relative_to(dest_resolved).as_posix()] = sha256_bytes(data)
    return dict(sorted(hashes.items()))


def checkout_zipball(dest_dir: Path) -> dict:
    raise RuntimeError("Network checkout is disabled in the offline sandbox.")


def deploy_site_dir(site_dir: Path, confirm_push: bool) -> dict:
    # Compatibility with the original interface, without a write path.
    raise RuntimeError("Deployment excluded from the local review package.")
