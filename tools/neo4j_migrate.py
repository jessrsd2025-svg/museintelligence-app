#!/usr/bin/env python3
"""Neo4j Cypher migration runner — MuseIntelligence ICD203 (Phase 4).

Runs a Neo4j Cypher migration file against a Neo4j instance.

This file is the shared runner (tools/neo4j_migrate.py in the app
repo, @ c74c64b) PLUS one bug fix (2026-11-28, blog ontology):
``check_cypher`` used to count (), [], {} inside string literals,
which false-positived on any post title containing an unmatched
bracket (32 statements in neo4j/migrate_blog_ontology.cypher). The
fix (``count_outside_strings``) counts brackets only outside
single-quoted strings. The fix is backward-compatible: the repo-map
migration (neo4j/migrate_repository_map.cypher, 255 statements)
still passes --check with this runner. At push time this file should
replace tools/neo4j_migrate.py in the app repo (one-file change);
until then, use this copy for the blog-ontology migration and the
original for the repo-map migration.

The --cypher flag selects the migration file (the repo-map migration
is the default). Use it for the blog ontology:
  python3 tools/neo4j_migrate.py --check --cypher neo4j/migrate_blog_ontology.cypher
  python3 tools/neo4j_migrate.py --dry-run --cypher neo4j/migrate_blog_ontology.cypher
  python3 tools/neo4j_migrate.py --apply --confirm --cypher neo4j/migrate_blog_ontology.cypher

Governance (AGENTS.md §12, §13, §17; agents.md §2.5, §3.5):
  - DEFAULT is --dry-run: prints every Cypher statement that would run.
    It does NOT connect to Neo4j and does NOT import the ``neo4j`` package.
  - --apply actually connects and runs, and REQUIRES an explicit --confirm
    flag in the same invocation. Without --confirm it refuses (non-zero
    exit) and connects to nothing. Applying the migration is a
    parent/human-signed action (gate E3); it is never a subagent action.
  - The ``neo4j`` package is imported LAZILY inside the apply path only,
    so --check and --dry-run work with no Neo4j driver installed and no
    server running.
  - The password is read from the NEO4J_PASSWORD environment variable or
    prompted with getpass. It is NEVER logged and NEVER written to disk.

Usage (from the repository root):
  python3 tools/neo4j_migrate.py --check
  python3 tools/neo4j_migrate.py --dry-run
  python3 tools/neo4j_migrate.py --apply --confirm

Connection defaults (override with flags or environment):
  NEO4J_URI      (default neo4j://localhost:7687)
  NEO4J_USER     (default neo4j)
  NEO4J_PASSWORD (no default; prompted with getpass if --apply is given)

Exit codes: 0 on success; 1 on refusal (e.g. --apply without --confirm);
2 on usage/validation errors; 3 on a failed apply.
"""

import argparse
import getpass
import os
import re
import sys

DEFAULT_CYPHER_RELATIVE = os.path.join("neo4j", "migrate_repository_map.cypher")

# Statements that are schema DDL, not data writes. --check accepts them.
_SCHEMA_PREFIXES = ("CREATE CONSTRAINT", "CREATE INDEX")


def resolve_cypher_path(explicit):
    """Resolve the Cypher file path.

    Priority: the explicit --cypher argument; then
    neo4j/migrate_repository_map.cypher relative to the current working
    directory; then the same path relative to this script's repository
    root (the script lives in tools/, so the root is one level up).
    """
    if explicit:
        return explicit
    cwd_candidate = os.path.join(os.getcwd(), DEFAULT_CYPHER_RELATIVE)
    if os.path.isfile(cwd_candidate):
        return cwd_candidate
    script_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    root_candidate = os.path.join(script_root, DEFAULT_CYPHER_RELATIVE)
    if os.path.isfile(root_candidate):
        return root_candidate
    return cwd_candidate


def read_cypher(path):
    """Read the Cypher file as UTF-8 text."""
    with open(path, "r", encoding="utf-8") as handle:
        return handle.read()


def strip_comments(text):
    """Remove // line comments and /* ... */ block comments.

    String literals in this migration contain no comment markers, so a
    plain textual strip is sufficient here. This is a static validator,
    not a Cypher parser.
    """
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.DOTALL)
    lines = []
    for line in text.splitlines():
        stripped = line.lstrip()
        if stripped.startswith("//"):
            continue
        lines.append(line)
    return "\n".join(lines)


def split_statements(text):
    """Split Cypher text into statements on ';' (outside string literals).

    Handles single-quoted strings (Cypher escapes a quote by doubling it:
    ''). Returns the list of non-empty statements, each stripped.
    """
    statements = []
    current = []
    in_string = False
    i = 0
    while i < len(text):
        ch = text[i]
        if ch == "'":
            if in_string and i + 1 < len(text) and text[i + 1] == "'":
                current.append("''")
                i += 2
                continue
            in_string = not in_string
            current.append(ch)
            i += 1
            continue
        if ch == ";" and not in_string:
            stmt = "".join(current).strip()
            if stmt:
                statements.append(stmt)
            current = []
            i += 1
            continue
        current.append(ch)
        i += 1
    tail = "".join(current).strip()
    if tail:
        statements.append(tail)
    return statements


def count_outside_strings(text, char):
    """Count occurrences of ``char`` outside single-quoted strings.

    Cypher escapes a quote by doubling it (''), so a doubled quote
    inside a string does not end the string. Brackets, parentheses,
    and braces inside a string literal are data (for example a post
    title containing an unmatched '['), not syntax — counting them
    would false-positive on any title that contains an unbalanced
    bracket. This is the fix for the shared runner's false-positive
    --check failures on the blog-ontology migration (32 statements),
    whose titles legitimately contain unmatched [, {, and ( characters.
    """
    count = 0
    in_string = False
    i = 0
    while i < len(text):
        ch = text[i]
        if ch == "'":
            if in_string and i + 1 < len(text) and text[i + 1] == "'":
                i += 2
                continue
            in_string = not in_string
            i += 1
            continue
        if ch == char and not in_string:
            count += 1
        i += 1
    return count


def check_cypher(text):
    """Validate the Cypher file statically (no live connection).

    Checks: at least one statement; every statement ends at a ';' (no
    unterminated trailing text); balanced (), [], {} per statement
    (counted OUTSIDE string literals — brackets inside a quoted
    string are data, not syntax; see count_outside_strings); every
    statement starts with a recognised keyword (CREATE, MERGE, MATCH) or
    is a comment-only remainder (already stripped). Returns
    (statements, errors).
    """
    errors = []
    cleaned = strip_comments(text)
    statements = split_statements(cleaned)
    if not statements:
        errors.append("no statements found in the Cypher file")
        return statements, errors
    # Unterminated trailing text: if the cleaned text does not end with
    # a ';' (ignoring trailing whitespace), the last chunk was not
    # terminated. split_statements keeps it as a statement, so flag it.
    if not cleaned.rstrip().endswith(";"):
        errors.append(
            "last statement is not terminated with ';' "
            "(unterminated trailing text)"
        )
    for idx, stmt in enumerate(statements, start=1):
        for opener, closer, name in (
            ("(", ")", "parentheses"),
            ("[", "]", "square brackets"),
            ("{", "}", "curly braces"),
        ):
            if count_outside_strings(stmt, opener) != count_outside_strings(stmt, closer):
                errors.append(
                    "statement %d: unbalanced %s" % (idx, name)
                )
        first = stmt.split(None, 1)[0].upper() if stmt.split() else ""
        if first not in ("CREATE", "MERGE", "MATCH"):
            errors.append(
                "statement %d: starts with unrecognised keyword %r "
                "(expected CREATE, MERGE, or MATCH)" % (idx, first)
            )
    return statements, errors


def build_parser():
    parser = argparse.ArgumentParser(
        description=(
            "Run the MuseIntelligence Neo4j repository-map migration. "
            "Default is --dry-run (prints statements, connects to nothing)."
        )
    )
    parser.add_argument(
        "--uri",
        default=os.environ.get("NEO4J_URI", "neo4j://localhost:7687"),
        help="Neo4j URI (env NEO4J_URI; default neo4j://localhost:7687)",
    )
    parser.add_argument(
        "--user",
        default=os.environ.get("NEO4J_USER", "neo4j"),
        help="Neo4j user (env NEO4J_USER; default neo4j)",
    )
    parser.add_argument(
        "--password",
        default=os.environ.get("NEO4J_PASSWORD"),
        help=(
            "Neo4j password (env NEO4J_PASSWORD). If not set and --apply "
            "is given, it is prompted with getpass. Never logged."
        ),
    )
    parser.add_argument(
        "--cypher",
        default=None,
        help="Path to the .cypher file (default: neo4j/migrate_repository_map.cypher)",
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Validate the Cypher file statically (balanced statements, recognised keywords). No connection.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print every statement that would run. Do not connect, do not import neo4j. (This is the default.)",
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Actually connect and run the migration. Requires --confirm in the same invocation.",
    )
    parser.add_argument(
        "--confirm",
        action="store_true",
        help="Human confirmation for --apply. Required; without it --apply refuses.",
    )
    return parser


def do_check(cypher_path):
    """--check mode: static validation only."""
    try:
        text = read_cypher(cypher_path)
    except OSError as exc:
        print("error: cannot read Cypher file %s: %s" % (cypher_path, exc), file=sys.stderr)
        return 2
    statements, errors = check_cypher(text)
    print("check: %s" % cypher_path)
    print("check: %d statements" % len(statements))
    if errors:
        for err in errors:
            print("check: FAIL: %s" % err, file=sys.stderr)
        return 2
    print("check: OK (balanced statements, recognised keywords, no live connection)")
    return 0


def do_dry_run(cypher_path):
    """--dry-run mode: print statements, connect to nothing."""
    try:
        text = read_cypher(cypher_path)
    except OSError as exc:
        print("error: cannot read Cypher file %s: %s" % (cypher_path, exc), file=sys.stderr)
        return 2
    statements, errors = check_cypher(text)
    if errors:
        for err in errors:
            print("dry-run: FAIL: %s" % err, file=sys.stderr)
        return 2
    print("dry-run: %s (%d statements; no connection, no neo4j import)" % (cypher_path, len(statements)))
    print("dry-run: the following statements WOULD run, in order:")
    for idx, stmt in enumerate(statements, start=1):
        print("-- [%d/%d] ------------------------------------------------" % (idx, len(statements)))
        print(stmt + ";")
    print("dry-run: done. Nothing was executed. To apply, run with --apply --confirm (human approval required).")
    return 0


def do_apply(args, cypher_path):
    """--apply mode: connect and run. Requires --confirm; imports neo4j lazily."""
    if not args.confirm:
        print(
            "REFUSED: --apply requires --confirm in the same invocation.\n"
            "Applying the Neo4j migration is a gated human action (gate E3).\n"
            "Re-run with: python3 tools/neo4j_migrate.py --apply --confirm\n"
            "Nothing was executed and no connection was opened.",
            file=sys.stderr,
        )
        return 1
    password = args.password
    if password is None:
        try:
            password = getpass.getpass("Neo4j password for user %r (not echoed, not stored): " % args.user)
        except (EOFError, KeyboardInterrupt):
            print("error: password prompt aborted; nothing was executed.", file=sys.stderr)
            return 1
        if not password:
            print("error: empty password; nothing was executed.", file=sys.stderr)
            return 1
    try:
        text = read_cypher(cypher_path)
    except OSError as exc:
        print("error: cannot read Cypher file %s: %s" % (cypher_path, exc), file=sys.stderr)
        return 2
    statements, errors = check_cypher(text)
    if errors:
        for err in errors:
            print("apply: FAIL: %s" % err, file=sys.stderr)
        return 2
    print("HUMAN APPROVAL: you confirmed this apply (--confirm).")
    print("This migration writes to Neo4j. It is a parent/human-signed action")
    print("(gate E3); it is never a subagent action. Every statement executed")
    print("below is logged with its result. The password is never logged.")
    # Lazy import: the neo4j package is only needed on the apply path.
    try:
        from neo4j import GraphDatabase
    except ImportError:
        print(
            "error: the 'neo4j' package is not installed. Install it with:\n"
            "  pip install neo4j\n"
            "(the 'neo4j-driver' package name is deprecated since 6.0.0; do not use it.)",
            file=sys.stderr,
        )
        return 2
    try:
        driver = GraphDatabase.driver(args.uri, auth=(args.user, password))
    except Exception as exc:  # noqa: BLE001 - report any connection failure
        print("error: could not connect to Neo4j at %s: %s" % (args.uri, exc), file=sys.stderr)
        return 3
    failed = 0
    try:
        with driver.session() as session:
            for idx, stmt in enumerate(statements, start=1):
                try:
                    result = session.run(stmt)
                    summary = result.consume()
                    counters = summary.counters
                    print(
                        "apply: [%d/%d] OK: %s (nodes_created=%d, "
                        "relationships_created=%d, properties_set=%d)" % (
                            idx,
                            len(statements),
                            stmt.splitlines()[0][:80],
                            counters.nodes_created,
                            counters.relationships_created,
                            counters.properties_set,
                        )
                    )
                except Exception as exc:  # noqa: BLE001 - log and continue
                    failed += 1
                    print(
                        "apply: [%d/%d] FAILED: %s: %s" % (
                            idx, len(statements), stmt.splitlines()[0][:80], exc
                        ),
                        file=sys.stderr,
                    )
    finally:
        driver.close()
    if failed:
        print("apply: FAILED: %d of %d statements failed." % (failed, len(statements)), file=sys.stderr)
        return 3
    print("apply: OK: all %d statements executed." % len(statements))
    return 0


def main(argv=None):
    parser = build_parser()
    args = parser.parse_args(argv)
    cypher_path = resolve_cypher_path(args.cypher)
    if args.check:
        return do_check(cypher_path)
    if args.apply:
        return do_apply(args, cypher_path)
    # Default (and --dry-run): print statements, connect to nothing.
    return do_dry_run(cypher_path)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except BrokenPipeError:
        # Output was piped to a reader that closed early (e.g. "| head").
        # Exit quietly instead of printing a traceback (standard Unix
        # behaviour for a closed pipe).
        try:
            sys.stdout.close()
        except Exception:
            pass
        sys.exit(0)
