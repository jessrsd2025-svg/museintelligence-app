#!/usr/bin/env python3
"""Build the MuseIntelligence blog-ontology Neo4j migration.

Reads the 580-post library snapshot (``museintelligence-library``,
``index.json`` + the post files under ``library/``) and writes
``neo4j/migrate_blog_ontology.cypher``: the jessrsd_blog ontology as a
Neo4j graph — one Blog node, one Post node per published post, Blog
CONTAINS Post edges, Post LINKS_TO Post edges (internal blog links),
and Post REFERENCES File edges (links to app-repo files).

The blog ontology is the connective tissue (Jesse, 2026-11-28): it is
the shared RAG retrieval corpus, the Neo4j graph mapping, and the MCP
access context. This migration is the Neo4j half of that: posts as
nodes, their links as edges, grounded in the library snapshot.

Governance (AGENTS.md §12, §13, §17; agents.md §2.5, §3.5):
  - Deterministic: output is byte-identical on re-run. Posts are
    sorted by post_id ascending; edges are sorted by (source, target);
    no timestamps are generated (the library's retrieval_timestamp is
    reused, never "now"). Re-running after a library re-scrape (583 /
    584 posts) regenerates the migration from the new snapshot.
  - MERGE-only nodes (never CREATE). Edges are MATCH...MERGE.
  - No causal predicates (PC-001 fail-closed). Only CONTAINS,
    LINKS_TO, REFERENCES appear as relationship types.
  - content_sha is the SHA-256 of the actual post file bytes. No
    digest is ever invented. A post file that cannot be read is a
    hard error, not a skipped post.
  - Stdlib only. No ``neo4j`` package, no network, no GitHub API.
    The 66 app-repo File paths come from parsing the repo-map
    migration file (``neo4j/migrate_repository_map.cypher``) — the
    same file the REFERENCES edges point at.

Link parsing rules (post bodies, frontmatter excluded):
  - LINKS_TO: an internal post URL
    ``https://jessrsdincyahoocom.wordpress.com/YYYY/MM/DD/<slug>/``.
    An edge is emitted only when the normalised URL matches a post in
    the snapshot (host + path, trailing slash stripped, query and
    fragment stripped, percent-decoding applied). One edge per ordered
    pair (deduped). Self-links are excluded. Media URLs
    (``wp-content/uploads``) and non-post URLs are excluded. A URL
    that looks like a post URL but matches no post in the snapshot
    (truncated, mangled, or pointing at a post outside the snapshot)
    is counted and reported, not silently dropped.
  - REFERENCES: a GitHub blob link to the app repo
    (host github.com, repo jessrsd2025-svg/museintelligence-app,
    a blob URL whose path is blob/<ref>/<path>). The <ref> in the
    posts is the live branch; the generator matches on the <path>
    only, never on the ref.
    An edge is emitted only when <path> matches one of the 66
    File-node paths in the repo-map migration. Library blob links
    (``museintelligence-library``) match no File node — the library
    is populated at Repository + Module level only — so no edge is
    emitted for them; they are counted and reported.

Usage (from the blog-ontology staging directory):
  python3 tools/build_blog_ontology.py
  python3 tools/build_blog_ontology.py --output /tmp/migrate_blog_ontology.cypher
  python3 tools/build_blog_ontology.py --library /path/to/museintelligence-library

Exit codes: 0 on success; 2 on usage/validation errors (missing
index, missing post file, unreadable repo-map migration, or a
string that cannot be represented safely in Cypher).
"""

import argparse
import hashlib
import json
import os
import re
import sys
from urllib.parse import unquote, urlparse

BLOG_NAME = "jessrsd's Blog"
BLOG_URL = "https://jessrsdincyahoocom.wordpress.com"
BLOG_SOURCE = "jessrsd_blogs"

WORDPRESS_HOST = "jessrsdincyahoocom.wordpress.com"
APP_REPO_HOST = "github.com"
APP_REPO_OWNER = "jessrsd2025-svg"
APP_REPO_NAME = "museintelligence-app"
LIBRARY_REPO_NAME = "museintelligence-library"

# Internal post URL: https://<host>/YYYY/MM/DD/<slug>/ — the slug
# character class excludes markdown punctuation that can trail a bare
# URL in a post body (* for bold, > for an HTML close, | for a table
# cell) and the usual URL terminators. Trailing sentence punctuation
# (.,;:!) is stripped from the slug after matching.
POST_URL_RE = re.compile(
    r"https?://"
    + re.escape(WORDPRESS_HOST)
    + r"/(\d{4})/(\d{2})/(\d{2})/([^/\s\)\]" + '"' + r"'#?*<>\|]+)/?",
    re.IGNORECASE,
)
MEDIA_URL_RE = re.compile(
    r"https?://" + re.escape(WORDPRESS_HOST) + r"/wp-content/uploads/",
    re.IGNORECASE,
)
APP_BLOB_RE = re.compile(
    r"https?://"
    + re.escape(APP_REPO_HOST)
    + r"/"
    + re.escape(APP_REPO_OWNER)
    + r"/"
    + re.escape(APP_REPO_NAME)
    + r"/blob/([^/\s\)\]" + '"' + r"'#?]+)/([^\s\)\]" + '"' + r"'#?]+)",
    re.IGNORECASE,
)
LIBRARY_BLOB_RE = re.compile(
    r"https?://"
    + re.escape(APP_REPO_HOST)
    + r"/"
    + re.escape(APP_REPO_OWNER)
    + r"/"
    + re.escape(LIBRARY_REPO_NAME)
    + r"/blob/([^/\s\)\]" + '"' + r"'#?]+)/([^\s\)\]" + '"' + r"'#?]+)",
    re.IGNORECASE,
)
FILE_PATH_RE = re.compile(r"MERGE \(f:File \{path: '((?:[^']|'')+)'\}\)")

# The runner (tools/neo4j_migrate.py) strips /* ... */ block comments
# textually, even inside string literals, so a string containing /*
# or */ would corrupt --check. No title, URL, or path in the snapshot
# contains them (verified at build time); fail loudly if one ever does.
FORBIDDEN_SUBSTRINGS = ("/*", "*/")


def resolve_defaults():
    """Resolve default paths relative to this script's repo root.

    The script lives in <repo>/tools/. The repo-map migration lives
    in this repo (<repo>/neo4j/). The library snapshot is a separate
    repo: its path comes from MUSEINTELLIGENCE_LIBRARY when set (CI
    clones it to a temp dir — see .github/workflows/gates.yml), else
    from the sibling checkout used on the build VM. Pass --library /
    --repo-map-cypher explicitly to override either default.
    """
    staging_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    notes_dir = os.path.dirname(staging_root)
    library = os.environ.get("MUSEINTELLIGENCE_LIBRARY") or os.path.join(
        notes_dir, "museintelligence-library"
    )
    return {
        "staging_root": staging_root,
        "library": library,
        "repo_map_cypher": os.path.join(
            staging_root, "neo4j", "migrate_repository_map.cypher"
        ),
        "output": os.path.join(staging_root, "neo4j", "migrate_blog_ontology.cypher"),
    }


def cypher_str(value):
    """Render a Python string as a Cypher single-quoted string literal.

    Cypher escapes a single quote by doubling it ('') and a backslash
    as \\\\. Newlines and carriage returns are escaped so a value can
    never break the statement layout. Raises ValueError on a value
    containing /* or */ (the runner strips block comments textually).
    """
    if not isinstance(value, str):
        raise ValueError("cypher_str expects a string, got %r" % type(value))
    for bad in FORBIDDEN_SUBSTRINGS:
        if bad in value:
            raise ValueError(
                "value contains %r, which the runner's comment stripper "
                "would corrupt: %r" % (bad, value[:80])
            )
    escaped = (
        value.replace("\\", "\\\\")
        .replace("'", "''")
        .replace("\n", "\\n")
        .replace("\r", "\\r")
    )
    return "'" + escaped + "'"


def cypher_unescape(value):
    """Inverse of the Cypher string escaping used for File paths.

    The repo-map migration writes paths with '' for a literal quote;
    undo that so the path compares equal to the blob-link path.
    """
    return value.replace("''", "'")


def normalize_post_url(url):
    """Normalise a WordPress post URL for matching.

    Scheme is ignored; host is lowercased; the path is percent-decoded
    and its trailing slash stripped; query and fragment are dropped.
    Returns "host/path" (no leading slash on the path).
    """
    parsed = urlparse(url)
    host = parsed.netloc.lower()
    path = unquote(parsed.path).rstrip("/")
    return host + path


def slug_of_url(url):
    """Last path segment of a post URL (percent-decoded)."""
    return unquote(urlparse(url).path.rstrip("/").rsplit("/", 1)[-1])


def strip_trailing_punctuation(slug):
    """Strip sentence punctuation that can trail a bare URL in prose.

    WordPress slugs never end in .,;:! — a trailing one is the
    sentence's punctuation, not part of the link.
    """
    return slug.rstrip(".,;:!")


def load_index(library_root):
    """Load index.json; return the list of post entries."""
    index_path = os.path.join(library_root, "index.json")
    try:
        with open(index_path, "r", encoding="utf-8") as handle:
            entries = json.load(handle)
    except OSError as exc:
        raise SystemExit("error: cannot read index %s: %s" % (index_path, exc))
    except ValueError as exc:
        raise SystemExit("error: index %s is not valid JSON: %s" % (index_path, exc))
    if not isinstance(entries, list) or not entries:
        raise SystemExit("error: index %s is not a non-empty list" % index_path)
    return entries


def load_repo_file_paths(repo_map_cypher_path):
    """Parse the 66 app-repo File paths from the repo-map migration."""
    try:
        with open(repo_map_cypher_path, "r", encoding="utf-8") as handle:
            text = handle.read()
    except OSError as exc:
        raise SystemExit(
            "error: cannot read repo-map migration %s: %s"
            % (repo_map_cypher_path, exc)
        )
    paths = set()
    for match in FILE_PATH_RE.finditer(text):
        paths.add(cypher_unescape(match.group(1)))
    if not paths:
        raise SystemExit(
            "error: no File paths parsed from %s (expected 66)"
            % repo_map_cypher_path
        )
    return paths


def body_text(post_file_bytes):
    """Return the markdown body of a post file (frontmatter excluded).

    Post files are YAML frontmatter between two --- lines, then the
    body. If the frontmatter delimiters are absent, the whole file
    is treated as the body.
    """
    text = post_file_bytes.decode("utf-8")
    parts = text.split("---", 2)
    return parts[2] if len(parts) == 3 else text


def parse_post_links(post_id, text, url_to_post_id, repo_file_paths, stats):
    """Parse one post body for LINKS_TO and REFERENCES edges.

    Returns (links_to_targets, references_files). Updates stats
    (self-links, unmatched post URLs, media URLs, library blob
    links, app blob links that match no File node).
    """
    links_to = set()
    references = set()

    for match in POST_URL_RE.finditer(text):
        slug = strip_trailing_punctuation(match.group(4))
        url = "https://%s/%s/%s/%s/%s/" % (
            WORDPRESS_HOST,
            match.group(1),
            match.group(2),
            match.group(3),
            slug,
        )
        target = url_to_post_id.get(normalize_post_url(url))
        if target is None:
            stats["unmatched_post_urls"].add(normalize_post_url(url))
            stats["unmatched_post_occurrences"] += 1
        elif target == post_id:
            stats["self_links"] += 1
        else:
            links_to.add(target)

    stats["media_urls"] += len(MEDIA_URL_RE.findall(text))

    for match in APP_BLOB_RE.finditer(text):
        path = strip_trailing_punctuation(unquote(match.group(2))).rstrip("/")
        if path in repo_file_paths:
            references.add(path)
        else:
            stats["app_blob_unmatched"].add((post_id, path))

    for match in LIBRARY_BLOB_RE.finditer(text):
        stats["library_blob_links"] += 1
        stats["library_blob_paths"].add(unquote(match.group(2)))

    return links_to, references


def build(library_root, repo_map_cypher_path):
    """Build the migration. Returns (cypher_text, stats)."""
    entries = load_index(library_root)
    repo_file_paths = load_repo_file_paths(repo_map_cypher_path)

    # Validate and sort the snapshot by post_id ascending. post_id is
    # the integer in source_id (SRC-WP-<id>).
    posts = []
    seen_ids = set()
    seen_source_ids = set()
    retrieval_timestamps = set()
    for entry in entries:
        for field in ("title", "date", "url", "source_id", "path", "retrieval_timestamp"):
            if field not in entry:
                raise SystemExit(
                    "error: index entry missing %r: %r" % (field, entry)
                )
        match = re.fullmatch(r"SRC-WP-(\d+)", entry["source_id"])
        if not match:
            raise SystemExit(
                "error: unexpected source_id %r (expected SRC-WP-<int>)"
                % entry["source_id"]
            )
        post_id = int(match.group(1))
        if post_id in seen_ids:
            raise SystemExit("error: duplicate post_id %d" % post_id)
        if entry["source_id"] in seen_source_ids:
            raise SystemExit("error: duplicate source_id %r" % entry["source_id"])
        seen_ids.add(post_id)
        seen_source_ids.add(entry["source_id"])
        retrieval_timestamps.add(entry["retrieval_timestamp"])
        posts.append(
            {
                "post_id": post_id,
                "source_id": entry["source_id"],
                "title": entry["title"],
                "slug": slug_of_url(entry["url"]),
                "date": entry["date"],
                "url": entry["url"],
                "path": entry["path"],
                "retrieval_timestamp": entry["retrieval_timestamp"],
            }
        )
    posts.sort(key=lambda p: p["post_id"])

    # The snapshot's retrieval timestamp: uniform in practice; if a
    # future re-scrape mixes values, use the latest (deterministic).
    retrieval_timestamp = max(retrieval_timestamps)
    if len(retrieval_timestamps) > 1:
        print(
            "warning: %d distinct retrieval_timestamps in the index; "
            "using the latest (%s) for the Blog node"
            % (len(retrieval_timestamps), retrieval_timestamp),
            file=sys.stderr,
        )

    url_to_post_id = {}
    for post in posts:
        normalized = normalize_post_url(post["url"])
        if normalized in url_to_post_id:
            raise SystemExit("error: duplicate normalised URL %r" % normalized)
        url_to_post_id[normalized] = post["post_id"]

    stats = {
        "self_links": 0,
        "unmatched_post_urls": set(),
        "unmatched_post_occurrences": 0,
        "media_urls": 0,
        "library_blob_links": 0,
        "library_blob_paths": set(),
        "app_blob_unmatched": set(),
    }
    links_to_edges = set()
    references_edges = set()
    for post in posts:
        post_file = os.path.join(library_root, post["path"])
        try:
            with open(post_file, "rb") as handle:
                file_bytes = handle.read()
        except OSError as exc:
            raise SystemExit(
                "error: cannot read post file %s (post %d): %s"
                % (post_file, post["post_id"], exc)
            )
        post["content_sha"] = hashlib.sha256(file_bytes).hexdigest()
        post["size"] = len(file_bytes)
        targets, files = parse_post_links(
            post["post_id"],
            body_text(file_bytes),
            url_to_post_id,
            repo_file_paths,
            stats,
        )
        for target in targets:
            links_to_edges.add((post["post_id"], target))
        for path in files:
            references_edges.add((post["post_id"], path))

    links_to_edges = sorted(links_to_edges)
    references_edges = sorted(references_edges)

    stats["post_count"] = len(posts)
    stats["links_to"] = len(links_to_edges)
    stats["references"] = len(references_edges)
    stats["repo_file_paths"] = len(repo_file_paths)
    stats["retrieval_timestamp"] = retrieval_timestamp

    cypher = render(posts, links_to_edges, references_edges, stats)
    return cypher, stats


def render(posts, links_to_edges, references_edges, stats):
    """Render the Cypher migration text from the computed data."""
    lines = []
    add = lines.append

    # --- Header -------------------------------------------------------
    add("// " + "=" * 79)
    add("// MuseIntelligence ICD203 — Neo4j Cypher migration: blog ontology")
    add("// File: neo4j/migrate_blog_ontology.cypher")
    add("//")
    add("// Purpose: populate the Neo4j blog-ontology graph from the")
    add("// jessrsd_blogs library snapshot (580 published WordPress posts,")
    add("// retrieval 2026-11-27T16:42:05Z). The blog ontology is the")
    add("// connective tissue (Jesse, 2026-11-28): the shared RAG retrieval")
    add("// corpus, the Neo4j graph mapping, and the MCP access context.")
    add("// Posts are nodes; the links between posts (LINKS_TO) and the")
    add("// links from posts to app-repo files (REFERENCES) are edges.")
    add("// The graph is the Spatial-mode context for the graph subagent")
    add("// and Neo4jContextMiddleware (agents.md §2.5, §3.5): a map for")
    add("// orientation, never navigation (navigation_suitability = 0).")
    add("//")
    add("// Baseline:")
    add("//   - Blog: jessrsd's Blog, https://jessrsdincyahoocom.wordpress.com")
    add("//     (source jessrsd_blogs). 580 published posts in the snapshot.")
    add("//   - Library repo: github.com/jessrsd2025-svg/museintelligence-library")
    add("//     @ e274753 (580-post snapshot, retrieval 2026-11-27T16:42:05Z).")
    add("//     The snapshot is 3 published posts behind the blog (18325,")
    add("//     18327, 18333) and does not include unpublished post 18272;")
    add("//     re-run tools/build_blog_ontology.py after the next library")
    add("//     re-scrape to regenerate from the fuller snapshot.")
    add("//   - App repo File nodes: the 66 files of")
    add("//     neo4j/migrate_repository_map.cypher @ 9a62a86. REFERENCES")
    add("//     edges point at those File nodes, so this migration runs")
    add("//     AFTER the repo-map migration.")
    add("//")
    add("// Epistemic status: every Post node carries content_sha, the")
    add("// SHA-256 of the actual library file bytes — verifiable, never")
    add("// invented. Post titles, slugs, dates, and URLs are reproduced")
    add("// from the library snapshot (index.json), human-reviewed: no.")
    add("// No claim in this file is VERIFIED_FACT.")
    add("//")
    add("// Governance (non-negotiable):")
    add("//   - Idempotent: every node is created with MERGE, never CREATE.")
    add("//     Re-running this migration is a no-op (ON CREATE SET only).")
    add("//   - No causal edges: the four prohibited causal predicates named in")
    add("//     governance/PC-001-amendment.md are ABSENT as relationship types")
    add("//     (PC-001 fail-closed; agents.md §8.1 Gate C2). Only the three")
    add("//     edge types of this schema appear: CONTAINS, LINKS_TO,")
    add("//     REFERENCES.")
    add("//   - Read-only by default: the graph subagent queries this graph; it")
    add("//     never writes to it (agents.md §2.5). This migration is a")
    add("//     parent/human-signed action (gate E3), never a subagent action.")
    add("//   - How to run: tools/neo4j_migrate.py --check --cypher")
    add("//     neo4j/migrate_blog_ontology.cypher, then --dry-run, then")
    add("//     --apply --confirm with human approval, AFTER the repo-map")
    add("//     migration has been applied. See docs/blog-ontology.md.")
    add("//")
    add("// Sources (provenance triad in docs/blog-ontology.md):")
    add("//   - SRC-LIBRARY-INDEX-2026-11-27 — museintelligence-library")
    add("//     index.json (580 entries) + library/<year>/<month>/*.md —")
    add("//     retrieval 2026-11-27T16:42:05Z. human-reviewed: no.")
    add("//   - SRC-APP-REPO-9A62A86 — the 66 app-repo File paths, parsed")
    add("//     from neo4j/migrate_repository_map.cypher @ 9a62a86.")
    add("//     human-reviewed: no.")
    add("//   - SRC-BLOG-ONTOLOGY-2026-11-28 — Jesse's direction that the")
    add("//     jessrsd_blog ontology is the connective tissue (shared RAG,")
    add("//     Neo4j mapping, MCP context). human-reviewed: no.")
    add("// " + "=" * 79)
    add("")

    # --- §1. Constraints and indexes ----------------------------------
    add("// " + "-" * 77)
    add("// §1. Constraints and indexes (Neo4j 5+; IF NOT EXISTS keeps this idempotent).")
    add("// " + "-" * 77)
    add("CREATE CONSTRAINT post_post_id_unique IF NOT EXISTS")
    add("  FOR (p:Post) REQUIRE p.post_id IS UNIQUE;")
    add("CREATE CONSTRAINT post_source_id_unique IF NOT EXISTS")
    add("  FOR (p:Post) REQUIRE p.source_id IS UNIQUE;")
    add("CREATE INDEX post_date_index IF NOT EXISTS")
    add("  FOR (p:Post) ON (p.date);")
    add("")

    # --- §2. Blog node -------------------------------------------------
    add("// " + "-" * 77)
    add("// §2. Blog node (the single source blog).")
    add("// " + "-" * 77)
    add("MERGE (b:Blog {name: %s})" % cypher_str(BLOG_NAME))
    add("  ON CREATE SET")
    add("    b.url = %s," % cypher_str(BLOG_URL))
    add("    b.source = %s," % cypher_str(BLOG_SOURCE))
    add("    b.post_count = %d," % stats["post_count"])
    add("    b.retrieval_timestamp = %s;" % cypher_str(stats["retrieval_timestamp"]))
    add("")

    # --- §3. Post nodes ------------------------------------------------
    add("// " + "-" * 77)
    add("// §3. Post nodes (%d posts, sorted by post_id ascending)." % stats["post_count"])
    add("// Source: library index.json + library/<year>/<month>/*.md.")
    add("// content_sha is the SHA-256 of the actual file bytes.")
    add("// " + "-" * 77)
    for post in posts:
        add("MERGE (p:Post {post_id: %d})" % post["post_id"])
        add("  ON CREATE SET")
        add("    p.source_id = %s," % cypher_str(post["source_id"]))
        add("    p.title = %s," % cypher_str(post["title"]))
        add("    p.slug = %s," % cypher_str(post["slug"]))
        add("    p.date = %s," % cypher_str(post["date"]))
        add("    p.url = %s," % cypher_str(post["url"]))
        add("    p.path = %s," % cypher_str(post["path"]))
        add("    p.content_sha = %s," % cypher_str(post["content_sha"]))
        add("    p.retrieval_timestamp = %s;" % cypher_str(post["retrieval_timestamp"]))
    add("")

    # --- §4. CONTAINS edges -------------------------------------------
    add("// " + "-" * 77)
    add("// §4. CONTAINS edges (Blog -> Post, one per post).")
    add("// " + "-" * 77)
    for post in posts:
        add(
            "MATCH (b:Blog {name: %s}), (p:Post {post_id: %d}) MERGE (b)-[:CONTAINS]->(p);"
            % (cypher_str(BLOG_NAME), post["post_id"])
        )
    add("")

    # --- §5. LINKS_TO edges -------------------------------------------
    add("// " + "-" * 77)
    add("// §5. LINKS_TO edges (Post -> Post).")
    add("// One edge per ordered pair, deduped and sorted. Only internal")
    add("// post URLs that resolve to a post in the snapshot are emitted;")
    add("// self-links, media URLs, and unresolvable post URLs are excluded")
    add("// (see docs/blog-ontology.md for the excluded counts).")
    add("// " + "-" * 77)
    for src_id, dst_id in links_to_edges:
        add(
            "MATCH (a:Post {post_id: %d}), (b:Post {post_id: %d}) MERGE (a)-[:LINKS_TO]->(b);"
            % (src_id, dst_id)
        )
    add("")

    # --- §6. REFERENCES edges -----------------------------------------
    add("// " + "-" * 77)
    add("// §6. REFERENCES edges (Post -> File).")
    add("// Only app-repo blob links whose <path> matches one of the 66")
    add("// File-node paths in neo4j/migrate_repository_map.cypher are")
    add("// emitted. Library blob links match no File node (the library is")
    add("// populated at Repository + Module level only) — none were found")
    add("// in this snapshot (see docs/blog-ontology.md). These edges need")
    add("// the repo-map migration applied first (the File nodes must exist).")
    add("// " + "-" * 77)
    for post_id, path in references_edges:
        add(
            "MATCH (p:Post {post_id: %d}), (f:File {path: %s}) MERGE (p)-[:REFERENCES]->(f);"
            % (post_id, cypher_str(path))
        )
    add("")

    # --- §7. Verification queries --------------------------------------
    add("// " + "-" * 77)
    add("// §7. Verification queries (run these AFTER the migration, read-only).")
    add("// Expected results are stated; a mismatch means the migration is incomplete.")
    add("//   MATCH (n) RETURN labels(n) AS label, count(n) AS n ORDER BY label;")
    add("//     Expect (this migration alone): Blog 1, Post %d." % stats["post_count"])
    add("//     With the repo-map migration also applied: Repository 2, Module 19,")
    add("//     File 66, Tool 6, Gate 18, Source 5, Claim 6.")
    add("//   MATCH (p:Post) RETURN count(p) AS posts;")
    add("//     Expect %d." % stats["post_count"])
    add("//   MATCH ()-[r]->() RETURN type(r) AS rel, count(r) AS n ORDER BY rel;")
    add("//     Expect (this migration alone): CONTAINS %d, LINKS_TO %d, REFERENCES %d."
        % (stats["post_count"], stats["links_to"], stats["references"]))
    add("//     With the repo-map migration also applied, add: CONTAINS 85,")
    add("//     DEPENDS_ON 19, USES 9, PROVENANCE 6, GATED_BY 6.")
    add("//   MATCH (p:Post) WHERE p.content_sha IS NULL RETURN count(p);")
    add("//     Expect 0 (every Post carries a verified content_sha).")
    add("//   MATCH (p:Post) WHERE p.content_sha IS NOT NULL RETURN count(p);")
    add("//     Expect %d." % stats["post_count"])
    add("// " + "-" * 77)
    add("// End of migration. Re-running this file is a no-op (MERGE + ON CREATE SET).")
    add("// The graph subagent and Neo4jContextMiddleware query this graph read-only")
    add("// (museintelligence/neo4j_query.py); they never write to it.")
    add("")

    return "\n".join(lines)


def build_parser():
    parser = argparse.ArgumentParser(
        description=(
            "Build the MuseIntelligence blog-ontology Neo4j migration "
            "from the library snapshot. Stdlib only; no network, no "
            "neo4j package. Deterministic: re-running produces "
            "byte-identical output."
        )
    )
    defaults = resolve_defaults()
    parser.add_argument(
        "--library",
        default=defaults["library"],
        help="Path to the museintelligence-library root (default: %(default)s)",
    )
    parser.add_argument(
        "--repo-map-cypher",
        default=defaults["repo_map_cypher"],
        help=(
            "Path to neo4j/migrate_repository_map.cypher, the source of "
            "the 66 File paths (default: %(default)s)"
        ),
    )
    parser.add_argument(
        "--output",
        default=defaults["output"],
        help="Path to write neo4j/migrate_blog_ontology.cypher (default: %(default)s)",
    )
    return parser


def main(argv=None):
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        cypher, stats = build(args.library, args.repo_map_cypher)
    except SystemExit as exc:
        print(str(exc), file=sys.stderr)
        return 2
    output_dir = os.path.dirname(os.path.abspath(args.output))
    try:
        os.makedirs(output_dir, exist_ok=True)
        with open(args.output, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(cypher)
    except OSError as exc:
        print("error: cannot write %s: %s" % (args.output, exc), file=sys.stderr)
        return 2
    print("blog-ontology: wrote %s" % args.output)
    print("blog-ontology: Blog 1, Post %d" % stats["post_count"])
    print(
        "blog-ontology: CONTAINS %d, LINKS_TO %d, REFERENCES %d"
        % (stats["post_count"], stats["links_to"], stats["references"])
    )
    print(
        "blog-ontology: statements %d (3 DDL + 1 Blog + %d Post + %d CONTAINS + %d LINKS_TO + %d REFERENCES)"
        % (
            3 + 1 + stats["post_count"] + stats["post_count"] + stats["links_to"] + stats["references"],
            stats["post_count"],
            stats["post_count"],
            stats["links_to"],
            stats["references"],
        )
    )
    print(
        "blog-ontology: repo File paths parsed: %d" % stats["repo_file_paths"]
    )
    print("blog-ontology: self-links excluded: %d" % stats["self_links"])
    print(
        "blog-ontology: unmatched internal post URLs: %d unique (%d occurrences)"
        % (len(stats["unmatched_post_urls"]), stats["unmatched_post_occurrences"])
    )
    for url in sorted(stats["unmatched_post_urls"]):
        print("blog-ontology:   unmatched: %s" % url)
    print("blog-ontology: media URLs excluded: %d" % stats["media_urls"])
    print(
        "blog-ontology: library blob links skipped: %d (%d unique paths)"
        % (stats["library_blob_links"], len(stats["library_blob_paths"]))
    )
    print(
        "blog-ontology: app blob links matching no File node: %d"
        % len(stats["app_blob_unmatched"])
    )
    for post_id, path in sorted(stats["app_blob_unmatched"]):
        print("blog-ontology:   unmatched app blob: post %d -> %s" % (post_id, path))
    print("blog-ontology: retrieval_timestamp: %s" % stats["retrieval_timestamp"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
