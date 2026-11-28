"""Read-only Neo4j subgraph queries — MuseIntelligence ICD203 (Phase 4).

Used by the graph subagent and Neo4jContextMiddleware (agents.md §2.5,
§3.5) to query the repository-map graph built by
``neo4j/migrate_repository_map.cypher`` and render a deterministic SVG.

Governance (AGENTS.md §13 Gate C1/C2; agents.md §2.5, §3.5):
  - READ-ONLY. This module never opens a read-write Neo4j session: every
    session is opened with ``default_access_mode="READ"``.
  - Any query containing a write keyword is REJECTED (ValueError) before
    execution — it is never sent to the server. Write keywords are matched
    case-insensitively as whole words, so a node property named e.g.
    ``created_at`` does not trip the check (``CREATE`` must appear as a
    standalone word). ``LOAD CSV`` is also rejected (it can write via
    APOC/load procedures in some framings), as are ``CALL apoc.*`` and
    ``CALL { ... }`` subqueries (a subquery can write; comments between
    ``CALL`` and ``{`` do not hide it).
  - The graph subagent may NEVER execute Neo4j write queries or Cypher
    migrations (agents.md §2.5). The migration itself is a
    parent/human-signed action (gate E3), never a subagent action.
  - The SVG rendering is deterministic: nodes and edges are sorted by
    their identifiers, coordinates are derived from the sorted order, and
    no timestamps are emitted. The same graph state produces the same SVG
    bytes. ``navigation_suitability=0`` is recorded on the SVG: the map
    is for orientation, never navigation or causal inference.

The ``neo4j`` package is imported LAZILY (inside the functions that need
it), so importing this module works with no Neo4j driver installed and
no server running. The only functions that need a live driver are the
ones that receive one; the pure helpers (validation, SVG rendering) need
no driver at all.

Record shape: ``query_subgraph`` expects the Cypher query to RETURN rows
whose values are node/edge mappings, e.g.::

    MATCH (n)-[r]->(m)
    RETURN n AS node, r AS rel, m AS other

A node value is either a dict with an ``id`` key (plus ``labels`` and
``properties`` where the driver supplies them) or a live-driver Node-like
object (``neo4j.graph.Node``: ``.element_id`` / ``.id``, ``.labels``,
dict-like properties). An edge value is either a dict with a ``type`` key
and ``start`` / ``end`` keys, or a live-driver Relationship-like object
(``neo4j.graph.Relationship``: ``.type``, ``.element_id`` / ``.id``,
``.start_node`` / ``.end_node``, dict-like properties). Both forms are
duck-typed (attribute checks only; the ``neo4j`` package is never
imported). Plain scalar values in a row are ignored. The function returns
``(nodes, edges, svg)`` where ``nodes`` and ``edges`` are sorted lists of
dicts and ``svg`` is a deterministic SVG string.
"""

import html
import re

__all__ = ["query_subgraph", "validate_read_only", "render_svg", "WRITE_KEYWORDS"]

# Write keywords rejected by validate_read_only (case-insensitive, whole
# word). "CALL apoc", "CALL {" and "LOAD CSV" are matched as phrases: a
# bare CALL to a built-in read procedure (e.g. CALL db.labels()) is a read
# and is allowed; CALL apoc.* and CALL { ... } subqueries can write, and
# LOAD CSV can write via APOC/load procedures in some framings. The
# CALL-subquery phrase allows /* */ block comments and // line comments
# between CALL and "{" so a comment cannot hide a subquery.
WRITE_KEYWORDS = (
    "CREATE",
    "MERGE",
    "SET",
    "DELETE",
    "REMOVE",
    "DROP",
    "DETACH",
    "FOREACH",
    "GRANT",
    "REVOKE",
    "DENY",
)

_WRITE_WORD_RE = re.compile(
    r"\b(" + "|".join(WRITE_KEYWORDS) + r")\b", re.IGNORECASE
)
_CALL_APOC_RE = re.compile(r"\bCALL\s+apoc\b", re.IGNORECASE)
_CALL_SUBQUERY_RE = re.compile(
    r"\bCALL\s*(?:/\*.*?\*/\s*|//[^\n]*\n\s*)*\{", re.IGNORECASE | re.DOTALL
)
_LOAD_CSV_RE = re.compile(r"\bLOAD\s+CSV\b", re.IGNORECASE)


def validate_read_only(query):
    """Raise ValueError if ``query`` contains a write operation.

    Checks, in order: the write-keyword list (whole word,
    case-insensitive); the ``CALL apoc`` phrase; the ``CALL {``
    subquery form (comments between ``CALL`` and ``{`` do not hide it);
    and the ``LOAD CSV`` phrase (it can write via APOC/load procedures
    in some framings, so it is never allowed in a read-only query).
    Returns the query unchanged when it passes.
    """
    if query is None or not str(query).strip():
        raise ValueError("empty query: a read-only Cypher query is required")
    text = str(query)
    match = _WRITE_WORD_RE.search(text)
    if match:
        raise ValueError(
            "write keyword %r is not allowed in a read-only query "
            "(agents.md §2.5: the graph subagent never executes writes)" % match.group(0).upper()
        )
    if _CALL_APOC_RE.search(text):
        raise ValueError(
            "CALL apoc.* is not allowed in a read-only query "
            "(APOC procedures can write)"
        )
    if _CALL_SUBQUERY_RE.search(text):
        raise ValueError(
            "CALL { ... } subqueries are not allowed in a read-only query "
            "(a subquery can write)"
        )
    if _LOAD_CSV_RE.search(text):
        raise ValueError(
            "LOAD CSV is not allowed in a read-only query "
            "(it can write via APOC/load procedures)"
        )
    return text


def _node_ref_id(value):
    """Identifier of a node-like value: element_id, else id, else str().

    Accepts a dict (``element_id`` / ``id`` keys), a Node-like object
    (``.element_id`` / ``.id`` attributes), or a plain scalar.
    """
    if isinstance(value, dict):
        ref = value.get("element_id") or value.get("id")
        return str(ref) if ref is not None else ""
    ref = getattr(value, "element_id", None) or getattr(value, "id", None)
    return str(ref) if ref is not None else str(value)


def _object_properties(value):
    """Properties of a live-driver object as a plain dict.

    A driver Node/Relationship is dict-like (``dict(value)`` yields its
    properties); if that fails, ``._properties`` is used when it is a
    dict. Returns {} when neither is available.
    """
    try:
        props = dict(value)
    except (TypeError, ValueError):
        props = None
    if isinstance(props, dict) and props:
        return props
    raw = getattr(value, "_properties", None)
    if isinstance(raw, dict):
        return raw
    return props if isinstance(props, dict) else {}


def _record_to_node(value):
    """Convert one record value to a node dict, or return None.

    Accepts either a dict mapping (``id`` plus ``labels`` / ``properties``)
    or a live-driver Node-like object (``neo4j.graph.Node``): ``.element_id``
    (falling back to ``.id``), ``.labels`` (an iterable of label strings),
    and dict-like properties (``dict(value)`` or ``._properties``).
    Duck-typed via attribute checks — the ``neo4j`` package is never
    imported here. A Relationship-like object (which has ``.type`` and no
    ``.labels``) returns None here and is handled by ``_record_to_edge``.
    """
    if isinstance(value, dict):
        if "type" in value:
            return None  # an edge, not a node
        if "id" not in value:
            return None
        node = {"id": str(value["id"])}
        labels = value.get("labels") or value.get("label")
        if labels:
            if isinstance(labels, (list, tuple)):
                node["labels"] = sorted(str(x) for x in labels)
            else:
                node["labels"] = [str(labels)]
        props = value.get("properties")
        if isinstance(props, dict):
            node["properties"] = {str(k): props[k] for k in sorted(props)}
        # A flat dict (e.g. {"id": ..., "path": ...}) also carries its fields.
        for key in sorted(value):
            if key not in ("id", "labels", "label", "properties"):
                node.setdefault("properties", {})[key] = value[key]
        return node
    # Live-driver Node-like object (neo4j.graph.Node). The old code
    # returned None here for every non-dict, so live queries silently
    # produced ([], [], empty SVG) — the dry-run blocker (Gemini 2026-11-28).
    labels = getattr(value, "labels", None)
    if labels is None:
        return None  # not node-like (no .labels attribute)
    node_id = getattr(value, "element_id", None) or getattr(value, "id", None)
    if node_id is None:
        return None
    node = {"id": str(node_id)}
    if isinstance(labels, str):
        label_list = [labels]
    else:
        try:
            label_list = sorted(str(x) for x in labels)
        except TypeError:
            label_list = [str(labels)]
    if label_list:
        node["labels"] = label_list
    props = _object_properties(value)
    if props:
        node["properties"] = {str(k): props[k] for k in sorted(props)}
    return node


def _record_to_edge(value):
    """Convert one record value to an edge dict, or return None.

    Accepts either a dict mapping (``type`` plus ``start`` / ``end``) or
    a live-driver Relationship-like object (``neo4j.graph.Relationship``):
    ``.type``, ``.element_id`` (falling back to ``.id``), ``.start_node`` /
    ``.end_node`` (Node objects, identified by their element_id/id), and
    dict-like properties (``dict(value)`` or ``._properties``).
    Duck-typed via attribute checks — the ``neo4j`` package is never
    imported here.
    """
    if isinstance(value, dict):
        if "type" not in value:
            return None
        edge = {"type": str(value["type"])}
        if "start" in value:
            edge["start"] = str(value["start"])
        if "end" in value:
            edge["end"] = str(value["end"])
        if "id" in value:
            edge["id"] = str(value["id"])
        props = value.get("properties")
        if isinstance(props, dict):
            edge["properties"] = {str(k): props[k] for k in sorted(props)}
        return edge
    # Live-driver Relationship-like object (neo4j.graph.Relationship).
    # The old code returned None here for every non-dict (same blocker).
    rel_type = getattr(value, "type", None)
    if rel_type is None:
        return None  # not relationship-like (no .type attribute)
    edge = {"type": str(rel_type)}
    rel_id = getattr(value, "element_id", None) or getattr(value, "id", None)
    if rel_id is not None:
        edge["id"] = str(rel_id)
    start = getattr(value, "start_node", None)
    if start is not None:
        edge["start"] = _node_ref_id(start)
    end = getattr(value, "end_node", None)
    if end is not None:
        edge["end"] = _node_ref_id(end)
    props = _object_properties(value)
    if props:
        edge["properties"] = {str(k): props[k] for k in sorted(props)}
    return edge


def _extract_graph(records):
    """Extract sorted (nodes, edges) from driver records.

    ``records`` is an iterable of mappings (driver Record objects support
    ``.values()``; plain dicts are also accepted). Nodes are deduplicated
    by id and sorted by id; edges are sorted by (type, start, end, id).
    """
    nodes = {}
    edges = []
    for record in records:
        if hasattr(record, "values"):
            values = record.values()
        elif isinstance(record, dict):
            values = list(record.values())
        else:
            values = [record]
        for value in values:
            node = _record_to_node(value)
            if node is not None:
                nodes.setdefault(node["id"], node)
                continue
            edge = _record_to_edge(value)
            if edge is not None:
                edges.append(edge)
    node_list = [nodes[key] for key in sorted(nodes)]
    edges.sort(key=lambda e: (e.get("type", ""), e.get("start", ""), e.get("end", ""), e.get("id", "")))
    return node_list, edges


def _node_label(node):
    """Display label for a node: its first label, else its id."""
    labels = node.get("labels") or []
    if labels:
        return labels[0]
    props = node.get("properties") or {}
    for key in ("path", "name", "id"):
        if key in props:
            return str(props[key])
    return node.get("id", "?")


def render_svg(nodes, edges, width=800, height=600):
    """Render a deterministic SVG for a (nodes, edges) subgraph.

    Nodes are placed on a circle in sorted-id order, so the layout is a
    pure function of the sorted node list: the same graph state produces
    the same SVG bytes. No timestamps are emitted. The SVG carries
    ``navigation_suitability="0"``: the map is for orientation, never
    navigation or causal inference.
    """
    import math

    nodes = sorted(nodes, key=lambda n: n.get("id", ""))
    edges = sorted(edges, key=lambda e: (e.get("type", ""), e.get("start", ""), e.get("end", ""), e.get("id", "")))
    cx, cy = width // 2, height // 2
    radius = min(width, height) // 2 - 60
    positions = {}
    n = len(nodes)
    for i, node in enumerate(nodes):
        angle = (2 * math.pi * i / n) if n else 0.0
        x = cx + radius * math.cos(angle)
        y = cy + radius * math.sin(angle)
        positions[node["id"]] = (x, y)
    parts = []
    parts.append(
        '<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" '
        'viewBox="0 0 %d %d" navigation_suitability="0">' % (width, height, width, height)
    )
    parts.append(
        '<desc>MuseIntelligence repository-map subgraph (read-only, '
        'deterministic). navigation_suitability=0: orientation only.</desc>'
    )
    for edge in edges:
        start = positions.get(edge.get("start", ""))
        end = positions.get(edge.get("end", ""))
        if start is None or end is None:
            continue
        parts.append(
            '<line x1="%.2f" y1="%.2f" x2="%.2f" y2="%.2f" stroke="#888888" stroke-width="1"/>'
            % (start[0], start[1], end[0], end[1])
        )
        mx, my = (start[0] + end[0]) / 2, (start[1] + end[1]) / 2
        parts.append(
            '<text x="%.2f" y="%.2f" font-size="10" fill="#555555">%s</text>'
            % (mx, my, html.escape(edge.get("type", "")))
        )
    for node in nodes:
        x, y = positions[node["id"]]
        label = _node_label(node)
        parts.append(
            '<circle cx="%.2f" cy="%.2f" r="18" fill="none" stroke="#b91c1c" stroke-width="2"/>'
            % (x, y)
        )
        parts.append(
            '<text x="%.2f" y="%.2f" font-size="11" text-anchor="middle" fill="#111111">%s</text>'
            % (x, y + 4, html.escape(label))
        )
    parts.append("</svg>")
    return "\n".join(parts) + "\n"


def query_subgraph(driver, query, parameters=None):
    """Run a read-only subgraph query and return (nodes, edges, svg).

    ``driver`` is a neo4j ``GraphDatabase.driver`` instance (or a test
    double with a compatible ``session()``). The session is opened
    READ-only (``default_access_mode="READ"``); the query is validated by
    ``validate_read_only`` before it is sent, and any write keyword
    raises ValueError without executing. Returns a tuple
    ``(nodes, edges, svg)``: sorted node/edge dicts and a deterministic
    SVG string. The ``neo4j`` package is not imported by this module;
    only the driver object supplied by the caller is used.
    """
    validate_read_only(query)
    params = dict(parameters or {})
    with driver.session(default_access_mode="READ") as session:
        result = session.run(query, params)
        records = list(result)
    nodes, edges = _extract_graph(records)
    svg = render_svg(nodes, edges)
    return nodes, edges, svg
