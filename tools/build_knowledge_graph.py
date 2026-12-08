#!/usr/bin/env python3
"""Build the MuseIntelligence knowledge-graph Neo4j migration (Layer 3).

Converged design Revision 2 (2026-12-08): a knowledge graph for each
point of data entry in the app, from derived keywords and the converged
keyphrases. Five EntryPoints (library non-post docs, readingroom,
defi-tracker, live-feed, claims-evidence); Snapshot nodes for dated
tracker/feed artifacts; Keyword nodes derived deterministically;
Keyphrase nodes only for the 12 Dec 3 seeds + Dec 4-7 daily converged
keyphrases. Descriptive edge allowlist only (PC-001 fail-closed);
quarantined material emits no keyword nodes/edges; post/markdown body
text is never parsed (titles, headings, keyphrase terms, feed/tracker
terms, Claim/Source text only).

Deterministic, stdlib-only, local inputs only. MERGE-only Cypher, DDL
constraints first. Re-running on unchanged inputs is byte-identical.
"""
import argparse, hashlib, html, json, os, re, sys
from collections import defaultdict

GENERATOR_VERSION = "1.0.0"
HOME = os.path.expanduser("~")
DEF = {
 "library": f"{HOME}/workspace/notes/museintelligence-library",
 "wp_dir": f"{HOME}/workspace/blog-pdfs-work",
 "live_feed": f"{HOME}/workspace/pwa-deploy/pwa-source/public/data/live-feed.json",
 "tracker_dir": f"{HOME}/workspace/goals/daily-defi-tracker-update-chainlink-dtcc-treasury-tokenization/hidden_files",
 "seed_doc": f"{HOME}/workspace/notes/jessrsd-blog-gemini-conversations-keyphrases.md",
 "layer1": f"{HOME}/workspace/notes/neo4j-migration/neo4j/migrate_repository_map.cypher",
 "layer2": f"{HOME}/workspace/notes/blog-ontology/neo4j/migrate_blog_ontology.cypher",
 "output": os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "neo4j", "migrate_knowledge_graph.cypher"),
}
# Trashed standalone MarketCall, folded into post 18442 (2026-12-06);
# its wp record still says publish, so exclusion is explicit + counted.
EXCLUDED_POSTS = {18438: "trashed; MarketCall folded into post 18442"}
QUARANTINED_IDS = set()  # quarantined material: never emits keywords

EDGE_ALLOWLIST = {"HAS_KEYWORD","HAS_SNAPSHOT","HAS_KEYPHRASE","CONTAINS_TERM",
                  "MENTIONS","CONTAINS","PRODUCES","USES_TOOL"}
PROHIBITED = {"CONTROLS","OWNS","FINANCES","EXECUTES_C2","CAUSES","ENABLES",
              "SECURES","FUNDS","DIRECTS"}
CAUSAL_LINT = re.compile(r"\b(controls|owns|finances|executes c2|causes|enables|secures|funds|directs)\b", re.I)
MLKEM_LINT = re.compile(r"ml-kem[^.]{0,80}(secur\w+|sign\w*)[^.]{0,40}on-chain|on-chain[^.]{0,40}sign\w*[^.]{0,80}ml-kem", re.I)

STOPWORDS = set("""the a an and or of to in for on with as by at from is are was were be been
it its this that these those not no never into over under across per via vs than then
dec dec. nov oct sep 2026 2025 2024 2027 news readingroom unmanned_news museintelligence
jessrsd jessrsd_svg blog post posts update daily new first second one two all more most
how what when where who why which while during before after between within without about
their they them he she we you our your his her
controls owns finances causes enables secures funds directs""".split())  # causal verbs: predicates, never keywords

# Versioned alias/concept table (v1): normalized term -> display form.
ALIASES = {
 "ml-kem":"ML-KEM","ml-dsa":"ML-DSA","slh-dsa":"SLH-DSA","fn-dsa":"FN-DSA","hqc":"HQC",
 "fips 203":"FIPS 203","fips 204":"FIPS 204","fips 205":"FIPS 205","eo 14412":"EO 14412",
 "dtcc":"DTCC","buidl":"BUIDL","chainlink":"Chainlink","ccip":"CCIP","ccip 2.0":"CCIP 2.0",
 "crypto-agility":"crypto-agility","post-quantum":"post-quantum","post quantum":"post-quantum",
 "collateral appchain":"Collateral AppChain","same-cusip digital twins":"same-CUSIP digital twins",
 "proof of reserve":"Proof of Reserve","data streams":"Data Streams","data feeds":"Data Feeds",
 "smartdata":"SmartData","fulcrum":"Fulcrum","cirg":"CIRG","genius act":"GENIUS Act",
 "stablecoin":"stablecoin","stablecoins":"stablecoins","treasury tokenization":"Treasury tokenization",
 "tokenization":"tokenization","polymarket":"Polymarket","neo4j":"Neo4j","rulechain":"RuleCHAIN",
 "aequitas":"AEQUITAS","pc-001":"PC-001","icd203":"ICD203","icd-203":"ICD-203",
 "geojson":"GeoJSON","ooda":"OODA","harvest now, decrypt later":"harvest now, decrypt later",
 "harvest-now-decrypt-later":"harvest-now-decrypt-later","oracle":"oracle","ccp":"CCP",
 "collateral":"collateral","netting":"netting","cloudflare":"Cloudflare","nist":"NIST",
 "quantum":"quantum","lattice":"lattice","key establishment":"key establishment",
 "digital signatures":"digital signatures","signatures":"signatures","pqc":"PQC",
 "rag":"RAG","mcp":"MCP","agents":"agents","governance":"governance","provenance":"provenance",
 "quarantine":"quarantine","ontology":"ontology","keyphrase":"keyphrase","keyphrases":"keyphrases",
 "usdt":"USDT","usdc":"USDC","wsteth":"wstETH","cftc":"CFTC","sec":"SEC",
}
DAILY_KEYPHRASES = [
 ("2026-12-04",18393,"EO 14412-aligned post-quantum rails for 24/7 collateral utilization — pairing 2030 key establishment (FIPS 203) with 2031 digital signatures (FIPS 204/205) as tokenized markets shift from issuance to live collateral"),
 ("2026-12-05",18406,"Compressed 2027 cryptographic and collateral clocks outrunning governed decision support — as Chainlink SmartData/DTA rails and Cloudflare's end-2027 PQ edge (FIPS 203 transport + PQ certs/JWTs) materialize Layer 5 ahead of GIOS red-teaming, EO 14412 CBoMs, and on-chain PQC signatures (FIPS 204/205)"),
 ("2026-12-06",18442,"Fail-closed verifiable tool invocation under live 23/5 market clocks — enforcing PC-001 across Chainlink Schema v10 feeds, DTCC's CRE collateral workflows (H1 2027 AppChain target), and the EO 14412 off-chain PQ (FIPS 203) / on-chain classical signature boundary while model pinning and red-team graph checks remain in build."),
 ("2026-12-07",18453,"Map the claim, never promote the claim across multi-CCP collateral corridors — enforcing PC-001 fail-closed and ICD-203 GeoJSON/CONVERGENT_MODE validation over Chainlink CRE, session-aware Data Streams, and sandbox Fulcrum as DTCC's 98% netting gap, bridge-upgrade pauses, and H1 2027 PQC pull-forwards collide."),
]
ENTRYPOINTS = [
 ("entry:library","Library documents (non-post)","library","App/spec markdowns not mirroring posts, deduplicated by content_sha","museintelligence-library (non-post markdowns)"),
 ("entry:readingroom","ReadingRoom posts","readingroom","Daily converged posts plus legacy corpus; titles only, body never parsed","WordPress records + 580-post library snapshot"),
 ("entry:defi-tracker","DeFi tracker","defi-tracker","Daily 09:00 update; dated Snapshot per run","tracker run logs"),
 ("entry:live-feed","Live Feed","live-feed","App landing-page snapshot; dated Snapshot per refresh","data/live-feed.json"),
 ("entry:claims-evidence","Claims / Evidence","claims-evidence","Claim and Source records that passed governance (Layer 1)","Layer 1 Claim/Source nodes"),
]

def sha(b): return hashlib.sha256(b).hexdigest()
def slug(s):
    s = re.sub(r"[^a-z0-9]+","-",s.lower()).strip("-")
    return s[:60].strip("-") or "x"
def cy(v):
    if v is None: return "null"
    if isinstance(v,bool): return "true" if v else "false"
    if isinstance(v,(int,float)): return repr(v)
    if isinstance(v,list): return "["+", ".join(cy(x) for x in v)+"]"
    return "'"+str(v).replace("\\","\\\\").replace("'","\\'")+"'"
def lint_text(text, where):
    if CAUSAL_LINT.search(text): raise ValueError(f"causal lint failed ({where}): {text[:120]}")
    if MLKEM_LINT.search(text): raise ValueError(f"ML-KEM transport-only lint failed ({where}): {text[:120]}")
    if "VERIFIED_FACT" in text: raise ValueError(f"VERIFIED_FACT in {where}")

def extract_terms(text):
    """Deterministic term extraction: alias concepts first, then tokens."""
    low = " "+re.sub(r"\s+"," ",html.unescape(text).lower())+" "
    terms=set()
    for alias in sorted(ALIASES, key=len, reverse=True):
        if re.search(r"(?<![a-z0-9-])"+re.escape(alias)+r"(?![a-z0-9-])", low):
            terms.add(alias)
    for tok in re.findall(r"[a-z][a-z0-9]*(?:[-/][a-z0-9]+)*", low):
        tok=tok.strip("-/")
        if len(tok)>=3 and tok not in STOPWORDS and not tok.isdigit():
            terms.add(tok)
    return terms

def main():
    ap=argparse.ArgumentParser()
    for k,v in DEF.items(): ap.add_argument("--"+k.replace("_","-"),default=v)
    a=ap.parse_args()
    skipped=[]; docs=[]  # doc: dict(id, entry, kind, ref label/key, terms, derivation, sha)
    def add_doc(doc):
        if doc["id"] in QUARANTINED_IDS:
            skipped.append((doc["id"],"quarantined: no keyword emission")); return
        docs.append(doc)

    # --- Layer 1/2 existing IDs (referential integrity) ---
    l1=open(a.layer1,encoding="utf-8").read(); l2=open(a.layer2,encoding="utf-8").read()
    tools=sorted(set(re.findall(r"MERGE \(t:Tool \{id: '([^']+)'\}\)",l1)))
    files1=set(re.findall(r"MERGE \(f:File \{path: '([^']+)'\}\)",l1))
    claims=dict(re.findall(r"MERGE \(c:Claim \{id: '([^']+)'\}\)\s*\n\s*ON CREATE SET\s*\n\s*c\.text = '((?:[^']|'')*)'",l1))
    sources=dict(re.findall(r"MERGE \(s:Source \{source_id: '([^']+)'\}\)\s*\n\s*ON CREATE SET\s*\n\s*s\.source_locator = '((?:[^']|'')*)'",l1))
    posts2=set(int(x) for x in re.findall(r"MERGE \(p:Post \{post_id: (\d+)\}\)",l2))
    assert len(tools)==6 and len(claims)==6 and len(sources)==5 and len(posts2)==580, (len(tools),len(claims),len(sources),len(posts2))

    # --- Posts: 580 snapshot + delta wp records, dedup by post_id/content_sha ---
    index=json.load(open(os.path.join(a.library,"index.json"),encoding="utf-8"))
    posts={}; seen_sha={}
    for e in index:
        pid=int(e["source_id"].split("-")[-1]); path=os.path.join(a.library,e["path"])
        data=open(path,"rb").read(); digest=sha(data)
        if digest in seen_sha: skipped.append((f"post:{pid}",f"duplicate content_sha of post {seen_sha[digest]}")); continue
        seen_sha[digest]=pid
        posts[pid]={"post_id":pid,"title":e["title"],"date":e["date"],"url":e["url"],
                    "content_sha":digest,"delta":pid not in posts2,"source":e["path"]}
    delta=[]
    for fn in sorted(os.listdir(a.wp_dir)):
        m=re.fullmatch(r"wp-(\d+)\.json",fn)
        if not m: continue
        pid=int(m.group(1))
        if pid in EXCLUDED_POSTS: skipped.append((f"post:{pid}",EXCLUDED_POSTS[pid])); continue
        if pid in posts: skipped.append((f"post:{pid}","already in 580 snapshot (dedup)")); continue
        raw=open(os.path.join(a.wp_dir,fn),"rb").read(); d=json.loads(raw)
        t=d.get("title"); t=t.get("rendered") if isinstance(t,dict) else t
        posts[pid]={"post_id":pid,"title":html.unescape(t or ""),"date":d.get("date"),
                    "url":d.get("URL") or d.get("link"),"content_sha":sha(raw),
                    "delta":pid not in posts2,"source":fn}
        if posts[pid]["delta"]: delta.append(pid)
    delta.sort()
    for pid in sorted(posts):
        p=posts[pid]
        add_doc({"id":f"post:{pid}","entry":"entry:readingroom","kind":"Post","key":pid,
                 "terms":extract_terms(p["title"]),"derivation":"post-title","sha":p["content_sha"]})

    # --- Library non-post docs only (post-mirrors resolve to Post nodes) ---
    lib_files=[]
    for root,dirs,fnames in os.walk(a.library):
        dirs[:] = [d for d in dirs if d not in ("library","__pycache__",".git")]
        for fn in sorted(fnames):
            if fn.endswith(".md"): lib_files.append(os.path.join(root,fn))
    for path in sorted(lib_files):
        rel=os.path.relpath(path,a.library); data=open(path,"rb").read(); digest=sha(data)
        if digest in seen_sha:
            skipped.append((f"library:{rel}",f"post-mirror duplicate of post {seen_sha[digest]}")); continue
        seen_sha[digest]=rel
        headings=[l.lstrip("# ").strip() for l in data.decode("utf-8","replace").splitlines()
                  if re.match(r"#{1,2}\s",l)]
        node_path="museintelligence-library/"+rel
        add_doc({"id":f"file:{node_path}","entry":"entry:library","kind":"File","key":node_path,
                 "terms":extract_terms(" ".join(headings)),"derivation":"library-heading",
                 "sha":digest,"delta_file":node_path not in files1,"size":len(data)})

    # --- Snapshots: tracker runs (section headings) + Live Feed (group/item terms) ---
    snapshots=[]
    for fn in sorted(os.listdir(a.tracker_dir)):
        m=re.fullmatch(r"run-(\d{4}-\d{2}-\d{2})\.md",fn)
        if not m: continue
        raw=open(os.path.join(a.tracker_dir,fn),"rb").read()
        headings=[l.lstrip("# ").strip() for l in raw.decode("utf-8","replace").splitlines()
                  if re.match(r"#{1,2}\s",l)]
        sid=f"snapshot:defi-tracker:{m.group(1)}"
        snapshots.append({"id":sid,"entry":"entry:defi-tracker","date":m.group(1),
                          "sha256":sha(raw),"source":fn})
        add_doc({"id":sid,"entry":"entry:defi-tracker","kind":"Snapshot","key":sid,
                 "terms":extract_terms(" ".join(headings)),"derivation":"tracker-section","sha":sha(raw)})
    raw=open(a.live_feed,"rb").read(); feed=json.loads(raw)
    fdate=(feed.get("snapshot_timestamp_utc") or "")[:10]
    sid=f"snapshot:live-feed:{fdate}"
    snapshots.append({"id":sid,"entry":"entry:live-feed","date":fdate,"sha256":sha(raw),
                      "source":"data/live-feed.json"})
    feed_text=" ".join([g.get("title","")+" "+" ".join(g.get("items",[])) for g in feed.get("groups",[])]
                       +[feed.get("stablecoin_snapshot",{}).get("title","")])
    add_doc({"id":sid,"entry":"entry:live-feed","kind":"Snapshot","key":sid,
             "terms":extract_terms(feed_text),"derivation":"live-feed-term","sha":sha(raw)})

    # --- Claims / Sources (governance-passed Layer 1 records) ---
    for cid,text in sorted(claims.items()):
        add_doc({"id":f"claim:{cid}","entry":"entry:claims-evidence","kind":"Claim","key":cid,
                 "terms":extract_terms(text.replace("''","'")),"derivation":"claim-text","sha":sha(text.encode())})
    for sid_,loc in sorted(sources.items()):
        add_doc({"id":f"source:{sid_}","entry":"entry:claims-evidence","kind":"Source","key":sid_,
                 "terms":extract_terms(loc.replace("''","'")+" "+sid_),"derivation":"source-text","sha":sha(loc.encode())})

    # --- Keyphrases: 12 seeds + Dec 4-7 daily ---
    seed_raw=open(a.seed_doc,"rb").read(); seed_text=seed_raw.decode("utf-8")
    keyphrases=[]
    parts=re.split(r"^### 2\.(\d+) (.+)$",seed_text,flags=re.M)
    for i in range(1,len(parts)-2,3):
        title=parts[i+1].strip(); body=parts[i+2].strip()
        text=re.sub(r"\s*\([^)]*\)\s*$","",title).strip()
        first=re.split(r"\n\s*\n",body)[0].replace("\n"," ").strip()
        first=re.sub(r"\*\*[^*]+\*\*\s*","",first)
        definition=(re.split(r"(?<=[.!?])\s",first)[0])[:400]
        keyphrases.append({"id":f"keyphrase:seed:{slug(text)}","text":text,"date":"2026-12-03",
            "source_post_id":None,"definition":definition,"source_doc":os.path.basename(a.seed_doc),
            "content_sha":sha(seed_raw)})
    assert len(keyphrases)==12, len(keyphrases)
    for date,pid,text in DAILY_KEYPHRASES:
        assert pid in posts, pid
        keyphrases.append({"id":f"keyphrase:{date}:{slug(text)}","text":text,"date":date,
            "source_post_id":pid,"definition":None,"source_doc":posts[pid]["source"],
            "content_sha":posts[pid]["content_sha"]})
    for kp in keyphrases:
        lint_text(kp["text"],kp["id"])
        if kp["definition"]: lint_text(kp["definition"],kp["id"]+" definition")
        kp["terms"]=extract_terms(kp["text"])
    for alias,disp in ALIASES.items(): lint_text(alias+" "+disp,"alias:"+alias)

    # --- Threshold: in keyphrase/alias OR doc_freq>=2 after dedup ---
    doc_freq=defaultdict(set); derivations=defaultdict(set)
    for d in docs:
        for t in d["terms"]:
            doc_freq[t].add(d["id"]); derivations[t].add(d["derivation"])
    kp_terms=set().union(*[k["terms"] for k in keyphrases]) if keyphrases else set()
    kept={}; breakdown={"keyphrase_or_alias":0,"doc_freq>=2":0,"both":0}
    for t in sorted(set(doc_freq)|kp_terms):
        in_kp = t in kp_terms or t in ALIASES
        multi = len(doc_freq.get(t,()))>=2
        if in_kp or multi:
            kept[t]=sorted(derivations.get(t,set()) | ({"keyphrase-term"} if t in kp_terms else set())
                           | ({"alias-table"} if t in ALIASES else set()))
            breakdown["both" if in_kp and multi else "keyphrase_or_alias" if in_kp else "doc_freq>=2"]+=1
    dropped=sorted(set(doc_freq)-set(kept))

    # --- Emit Cypher (sorted everywhere; MERGE-only) ---
    L=[]; counts=defaultdict(int)
    def node(stmt,label): L.append(stmt); counts["node:"+label]+=1
    def edge(stmt,typ):
        assert typ in EDGE_ALLOWLIST and typ not in PROHIBITED, typ
        L.append(stmt); counts["edge:"+typ]+=1
    L.append("/* Knowledge graph layer (Layer 3) — generated by tools/build_knowledge_graph.py v"+GENERATOR_VERSION)
    L.append("   Converged design Revision 2 (2026-12-08). MERGE-only; descriptive edge allowlist;")
    L.append("   PC-001 fail-closed; quarantine isolated; body text never parsed. Static validation only. */")
    for label,prop in [("EntryPoint","id"),("Snapshot","id"),("Keyword","term"),("Keyphrase","id")]:
        L.append(f"CREATE CONSTRAINT IF NOT EXISTS FOR (n:{label}) REQUIRE n.{prop} IS UNIQUE;")
    gov="label: 'GENERATED_ANALYSIS', confidence_weight: 0.0, graph_mutation_authorized: false, human_review_required: true"
    for eid,name,kind,desc,src in ENTRYPOINTS:
        node(f"MERGE (e:EntryPoint {{id: {cy(eid)}}}) ON CREATE SET e.name={cy(name)}, e.kind={cy(kind)}, e.description={cy(desc)}, e.source={cy(src)}, e.label='GENERATED_ANALYSIS', e.confidence_weight=0.0, e.graph_mutation_authorized=false, e.human_review_required=true;","EntryPoint")
    for s in sorted(snapshots,key=lambda x:x["id"]):
        node(f"MERGE (s:Snapshot {{id: {cy(s['id'])}}}) ON CREATE SET s.date={cy(s['date'])}, s.sha256={cy(s['sha256'])}, s.source={cy(s['source'])}, s.label='SOURCE_REPORTED', s.human_review_required=true;","Snapshot")
        edge(f"MATCH (e:EntryPoint {{id: {cy(s['entry'])}}}), (s:Snapshot {{id: {cy(s['id'])}}}) MERGE (e)-[:HAS_SNAPSHOT]->(s);","HAS_SNAPSHOT")
    for pid in delta:  # full delta Post nodes, never stubs
        p=posts[pid]
        node(f"MERGE (p:Post {{post_id: {pid}}}) ON CREATE SET p.title={cy(p['title'])}, p.date={cy(p['date'])}, p.url={cy(p['url'])}, p.content_sha={cy(p['content_sha'])}, p.source_id={cy('SRC-WP-'+str(pid))}, p.delta_layer3=true;","Post(delta)")
        edge(f"MATCH (b:Blog {{name: {cy(chr(39).join(['jessrsd','s Blog']))}}}), (p:Post {{post_id: {pid}}}) MERGE (b)-[:CONTAINS]->(p);","CONTAINS")
    delta_files=[d for d in docs if d["kind"]=="File"]
    for d in sorted(delta_files,key=lambda x:x["key"]):
        node(f"MERGE (f:File {{path: {cy(d['key'])}}}) ON CREATE SET f.size={d['size']}, f.content_sha={cy(d['sha'])}, f.delta_layer3=true;","File(delta)")
        edge(f"MATCH (e:EntryPoint {{id: 'entry:library'}}), (f:File {{path: {cy(d['key'])}}}) MERGE (e)-[:CONTAINS]->(f);","CONTAINS")
    for cid in sorted(claims):
        edge(f"MATCH (e:EntryPoint {{id: 'entry:claims-evidence'}}), (c:Claim {{id: {cy(cid)}}}) MERGE (e)-[:CONTAINS]->(c);","CONTAINS")
    for sid_ in sorted(sources):
        edge(f"MATCH (e:EntryPoint {{id: 'entry:claims-evidence'}}), (s:Source {{source_id: {cy(sid_)}}}) MERGE (e)-[:CONTAINS]->(s);","CONTAINS")
    for t in sorted(kept):
        node(f"MERGE (k:Keyword {{term: {cy(t)}}}) ON CREATE SET k.display_form={cy(ALIASES.get(t,t))}, k.derivations={cy(kept[t])}, k.doc_freq={len(doc_freq.get(t,()))}, k.label='GENERATED_ANALYSIS', k.confidence_weight=0.0, k.graph_mutation_authorized=false, k.human_review_required=true;","Keyword")
    for kp in sorted(keyphrases,key=lambda x:x["id"]):
        node(f"MERGE (kp:Keyphrase {{id: {cy(kp['id'])}}}) ON CREATE SET kp.text={cy(kp['text'])}, kp.date={cy(kp['date'])}, kp.source_post_id={cy(kp['source_post_id'])}, kp.definition={cy(kp['definition'])}, kp.source_doc={cy(kp['source_doc'])}, kp.content_sha={cy(kp['content_sha'])}, kp.generator_version={cy(GENERATOR_VERSION)}, kp.label='GENERATED_ANALYSIS', kp.confidence_weight=0.0, kp.graph_mutation_authorized=false, kp.human_review_required=true;","Keyphrase")
        if kp["source_post_id"]:
            edge(f"MATCH (p:Post {{post_id: {kp['source_post_id']}}}), (kp:Keyphrase {{id: {cy(kp['id'])}}}) MERGE (p)-[:HAS_KEYPHRASE]->(kp);","HAS_KEYPHRASE")
        for t in sorted(kp["terms"] & set(kept)):
            edge(f"MATCH (kp:Keyphrase {{id: {cy(kp['id'])}}}), (k:Keyword {{term: {cy(t)}}}) MERGE (kp)-[:CONTAINS_TERM]->(k);","CONTAINS_TERM")
    # MENTIONS + HAS_KEYWORD (entry aggregate w/o provenance props; snapshot carries provenance)
    entry_terms=defaultdict(set)
    for d in sorted(docs,key=lambda x:x["id"]):
        terms=sorted(d["terms"] & set(kept))
        entry_terms[d["entry"]].update(terms)
        if d["kind"]=="Snapshot":
            for t in terms:
                edge(f"MATCH (s:Snapshot {{id: {cy(d['key'])}}}), (k:Keyword {{term: {cy(t)}}}) MERGE (s)-[r:HAS_KEYWORD]->(k) ON CREATE SET r.source_doc={cy(d['id'])}, r.content_sha={cy(d['sha'])};","HAS_KEYWORD")
            continue
        match={"Post":f"(x:Post {{post_id: {d['key']}}})","File":f"(x:File {{path: {cy(d['key'])}}})",
               "Claim":f"(x:Claim {{id: {cy(d['key'])}}})","Source":f"(x:Source {{source_id: {cy(d['key'])}}})"}[d["kind"]]
        for t in terms:
            edge(f"MATCH {match}, (k:Keyword {{term: {cy(t)}}}) MERGE (x)-[r:MENTIONS]->(k) ON CREATE SET r.source_doc={cy(d['id'])}, r.content_sha={cy(d['sha'])};","MENTIONS")
    for eid in sorted(entry_terms):
        for t in sorted(entry_terms[eid]):
            edge(f"MATCH (e:EntryPoint {{id: {cy(eid)}}}), (k:Keyword {{term: {cy(t)}}}) MERGE (e)-[:HAS_KEYWORD]->(k);","HAS_KEYWORD")
    for pid in delta:
        edge(f"MATCH (e:EntryPoint {{id: 'entry:readingroom'}}), (p:Post {{post_id: {pid}}}) MERGE (e)-[:PRODUCES]->(p);","PRODUCES")
    for _,pid,_t in DAILY_KEYPHRASES:
        edge(f"MATCH (e:EntryPoint {{id: 'entry:defi-tracker'}}), (p:Post {{post_id: {pid}}}) MERGE (e)-[:PRODUCES]->(p);","PRODUCES")
    for eid,tool in [("entry:defi-tracker","TOOL-MKT-01"),("entry:defi-tracker","TOOL-CHAIN-01"),("entry:live-feed","TOOL-MKT-01")]:
        assert tool in tools
        edge(f"MATCH (e:EntryPoint {{id: {cy(eid)}}}), (t:Tool {{id: {cy(tool)}}}) MERGE (e)-[:USES_TOOL]->(t);","USES_TOOL")

    text="\n".join(L)+"\n"
    out=os.path.normpath(a.output); os.makedirs(os.path.dirname(out),exist_ok=True)
    open(out,"w",encoding="utf-8",newline="\n").write(text)
    report={"generator_version":GENERATOR_VERSION,"counts":dict(sorted(counts.items())),
      "posts_total":len(posts),"delta_post_ids":delta,"delta_file_paths":sorted(d["key"] for d in delta_files),
      "keywords_kept":len(kept),"threshold_breakdown":breakdown,"keywords_dropped_doc_freq_1":len(dropped),
      "snapshots":[s["id"] for s in sorted(snapshots,key=lambda x:x["id"])],
      "keyphrases":len(keyphrases),"skipped":sorted(skipped),"cypher_sha256":sha(text.encode()),
      "cypher_bytes":len(text.encode())}
    print(json.dumps(report,indent=2,sort_keys=True))
    return 0

if __name__=="__main__":
    sys.exit(main())
