#!/usr/bin/env python3
"""Bring the site files that depend on qtl.csv and gwas.csv in line with them after load_new_harvest.py.

    python3 scripts/refresh_after_harvest.py --work DIR [--site website/public/data]

DIR is a scratch project copy holding the changed data/processed/records_deduplicated.tsv and
analysis/tables/coordinates_lifted.tsv written by load_new_harvest.py, and the output of
`python3 analysis/hotspot_analysis.py DIR` (run from a copy of that script in DIR/analysis).
Hotspots keep the id they had: a region overlapping an earlier hotspot takes its id, a new region the next free one.
The computed meta-QTL and within-study multi-trait QTL are separate analyses and are not changed here, apart from the
hotspot each meta-QTL lies in.
"""
import argparse
import csv
import gzip
import html
import json
import os
import re
import sys
from collections import Counter, defaultdict

import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import export_gene_index as gi                      # noqa: E402
from load_new_harvest import HARV, LABEL, PFX       # noqa: E402

csv.field_size_limit(10 ** 9)
CHRS = [f"{g}{i:02d}" for g in "AD" for i in range(1, 14)]


def read(p, d=","):
    op = gzip.open if p.endswith(".gz") else open
    with op(p, "rt", newline="", encoding="utf-8") as f:
        r = csv.DictReader(f, delimiter=d)
        return list(r), list(r.fieldnames)


def write(p, fields, rows):
    op = gzip.open if p.endswith(".gz") else open
    with op(p, "wt", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fields, extrasaction="ignore", restval="", lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", required=True)
    ap.add_argument("--site", default=f"{ROOT}/website/public/data")
    a = ap.parse_args()
    site, T = a.site, f"{a.work}/analysis/tables"
    label = lambda s: re.sub(r"(^|; )([a-z ]+)(?= \(|$)", lambda m: m[1] + LABEL.get(m[2], m[2]), s)  # noqa: E731

    # ---- hotspots and windows
    old, HF = read(f"{site}/hotspots.csv")
    new, _ = read(f"{T}/hotspots.tsv", "\t")
    nxt = max(int(h["hotspot_id"][3:]) for h in old) + 1
    taken, hmap = set(), {}
    for h in new:
        ov = [(min(int(h["end"]), int(o["end"])) - max(int(h["start"]), int(o["start"])), o["hotspot_id"]) for o in old if o["chromosome"] == h["chromosome"]]
        ov = [x for x in sorted(ov, reverse=True) if x[0] > 0 and x[1] not in taken]
        if ov:
            h["hotspot_id"] = ov[0][1]
        else:
            h["hotspot_id"] = f"CHS{nxt:03d}"
            nxt += 1
        taken.add(h["hotspot_id"])
        h["trait_categories"], h["dominant_category"] = label(h["trait_categories"]), LABEL.get(h["dominant_category"], h["dominant_category"])
        h.update(start_mb=str(int(h["start"]) / 1e6), end_mb=str(int(h["end"]) / 1e6), n_categories=h["n_trait_categories"])
    span = {o["hotspot_id"]: (o["chromosome"], o["start"], o["end"]) for o in old}
    changed = [h for h in new if span.get(h["hotspot_id"]) != (h["chromosome"], h["start"], h["end"])]
    new.sort(key=lambda h: h["hotspot_id"])
    write(f"{site}/hotspots.csv", HF, new)
    wins, _ = read(f"{T}/windows_2mb.tsv", "\t")
    write(f"{site}/windows.csv", read(f"{site}/windows.csv")[1], wins)
    for h in new:
        hmap.setdefault(h["chromosome"], []).append((int(h["start"]), int(h["end"]), h["hotspot_id"]))

    def hs(c, x):
        return next((i for s, e, i in hmap.get(c, []) if s <= x < e), "")

    qtl, QF = read(f"{site}/qtl.csv")
    gwas, GF = read(f"{site}/gwas.csv")
    clus, CF = read(f"{site}/clusters.csv")
    for r in qtl + gwas + clus:
        r["hotspot_id"] = hs(r["chromosome"], float(r["map_bp"])) if r["map_bp"] else ""
    write(f"{site}/qtl.csv", QF, qtl)
    write(f"{site}/gwas.csv", GF, gwas)
    write(f"{site}/clusters.csv", CF, clus)
    mq, MF = read(f"{site}/mqtl.csv")
    for h in changed:
        for r in mq:
            if r["chromosome"] == h["chromosome"] and int(h["start"]) <= float(r["position_mb"]) * 1e6 < int(h["end"]):
                r["hotspot_id"] = h["hotspot_id"]
    write(f"{site}/mqtl.csv", MF, mq)
    at = {r["mqtl_id"]: r["hotspot_id"] for r in mq}
    mc, XF = read(f"{site}/multitrait_mqtl_clusters.csv")
    for r in mc:
        x = {at.get(i, "") for i in r["mqtl_ids"].split("; ")} - {""}
        if x != set(r["hotspots"].split("; ")) - {""}:
            r["hotspots"] = "; ".join(sorted(x))
    write(f"{site}/multitrait_mqtl_clusters.csv", XF, mc)

    # ---- genes: expression per changed hotspot, candidate genes of the new records, intervals per chromosome
    p = f"{site}/genes/expr/intervals.json"
    iv = json.load(open(p))
    expr = pd.read_csv(f"{site}/downloads/gene_expression_tm1_organs.csv.gz")
    mid = (expr.start + expr.end) // 2
    for h in changed:
        x = expr[(expr.chromosome == h["chromosome"]) & (mid >= int(h["start"])) & (mid < int(h["end"]))]
        iv[h["hotspot_id"]] = [len(x), int(x.peak_class.notna().sum()), int(x.fibre_preferential.sum()), int((x.peak_class == "fibre").sum()), int((x.peak_class == "seed").sum())]
    json.dump(iv, open(p, "w"), separators=(",", ":"))

    shards = {}
    idx = json.load(open(f"{site}/genes/index.json"))
    for i in range(gi.N_SHARDS):
        sh = shards[i] = json.load(open(f"{site}/genes/alias/{i:02d}.json"))
        for k in list(sh):
            keep = [x for x in sh[k]["r"] if not x[0].startswith(PFX)]
            idx["candidate_gene_mentions"] -= len(sh[k]["r"]) - len(keep)
            sh[k]["r"] = keep
            if not keep and not sh[k]["g"]:
                del sh[k]
    for r, kind in [(r, "QTL") for r in qtl] + [(r, "GWAS") for r in gwas]:
        if r["id"].startswith(PFX) and r["candidate_gene"] and r["trait"] != "Unclassified":
            for tok in re.split(r"[;,\s/|]+", r["candidate_gene"]):
                tok = tok.strip("()[]\"'")
                if gi.GENE_TOKEN.match(tok):
                    k = gi.norm(tok)
                    b = shards[gi.shard_of(k)].setdefault(k, {"g": [], "r": []})["r"]
                    v = [r["id"], kind, r["parameter"], r["chromosome"], r["reference"]]
                    if v not in b:
                        b.append(v)
                        idx["candidate_gene_mentions"] += 1
    for i, sh in shards.items():
        json.dump(sh, open(f"{site}/genes/alias/{i:02d}.json", "w"), separators=(",", ":"))

    lifted, _ = read(f"{T}/coordinates_lifted.tsv", "\t")
    lt = {r["record_id"]: r for r in lifted}
    rows = [[r["chromosome"], "M", r["mqtl_id"], r["trait"], r["category"], int(float(r["ci_start_mb"]) * 1e6), int(float(r["ci_end_mb"]) * 1e6),
             int(r["n_studies"]), r["confidence"]] for r in mq]
    rows += [[h["chromosome"], "H", h["hotspot_id"], h["top_traits"][:80], h["dominant_category"], int(h["start"]), int(h["end"]), h["n_studies"], ""] for h in new]
    for data, kind, rid in ((qtl, "Q", "id"), (gwas, "G", "lead_record")):
        for r in data:
            if r["map_bp"] and r["map_chr"]:
                x = lt.get(r[rid])
                if x and x["Gh_UTX_v2.1_start"] and x["Gh_UTX_v2.1_chr"] == r["map_chr"]:
                    s = int(float(x["Gh_UTX_v2.1_start"]))
                    e = int(float(x["Gh_UTX_v2.1_end"] or s))
                else:
                    s = e = int(r["map_bp"])
                rows.append([r["map_chr"], kind, r["id"], r["parameter"], r["trait"], min(s, e), max(s, e), r["lod"] if kind == "Q" else r["n_studies"], r["map_method"]])
    by = defaultdict(list)
    for r in rows:
        if r[0] in CHRS:
            by[r[0]].append(r[1:])
    for c in by:
        json.dump(sorted(by[c], key=lambda r: r[4]), open(f"{site}/genes/intervals/{c}.json", "w"), separators=(",", ":"))
    idx["intervals"] = sum(map(len, by.values()))
    json.dump(idx, open(f"{site}/genes/index.json", "w"), indent=1)

    # ---- home page profile (studies per bin), when the site has one
    p = f"{site}/home_profile.json"
    if os.path.exists(p):
        prof = json.load(open(p))
        bins = defaultdict(set)
        for r in qtl + gwas:
            if r["map_bp"]:
                bins[r["map_chr"], int(r["map_bp"]) // prof["bin"]].add(r["doi"] or r["reference"])
        prof["studies"] = {c: [len(bins[c, i]) for i in range(len(v))] for c, v in prof["studies"].items()}
        json.dump(prof, open(p, "w"), separators=(",", ":"))

    # ---- literature, studies, accounting
    added = Counter(r["doi"].replace("https://doi.org/", "").lower() for r in qtl + gwas if r["id"].startswith(PFX))
    cat = Counter()
    for r in read(f"{ROOT}/data/literature/extracted/literature_table_catalog.tsv", "\t")[0]:
        cat[r["paper_id"]] += int(r["n_records"])
    studies = {s["doi"].lower(): s for s in read(f"{HARV}/cotton_studies.csv")[0]}
    lit, LF = read(f"{site}/literature.csv")
    pmids = {s["pmid"]: k for k, s in studies.items()}
    for r in lit:
        k = pmids.get(r["pmid"])
        if k and added[k]:
            base = cat[r["pmcid"] or "doi:" + k]
            # the COT014 rows were already counted when the paper was first read
            r["records_extracted"] = str(base + (0 if studies[k]["study_id"] == "COT014" else added[k]))
    write(f"{site}/literature.csv", LF, lit)
    st, SF = read(f"{site}/downloads/studies.csv.gz")
    known = {r["doi"].lower(): r for r in read(f"{ROOT}/data/processed/studies.tsv", "\t")[0] if r["doi"]}
    st = [r for r in st if r["doi"].lower() not in studies or r["doi"].lower() in known]
    for r in st:
        k = r["doi"].lower()
        if added[k] and studies[k]["study_id"] != "COT014":
            r["n_records"] = str(int(known[k]["n_records"]) + added[k])
    for k, n in added.items():
        if k not in known:
            s = studies[k]
            mine = [r for r in qtl + gwas if r["id"].startswith(PFX) and r["doi"].lower().endswith(k)]
            st.append(dict(pmid=s["pmid"], doi=s["doi"], year=s["year"], citation=f"{s['first_author']} et al. {html.unescape(s['title'])}. {s['journal']}. {s['year']}",
                           sources="Literature", n_records=str(n), n_duplicates="0", record_types="QTL", n_traits=str(len({r["parameter"] for r in mine}))))
    write(f"{site}/downloads/studies.csv.gz", SF, st)
    state = Counter()
    note = defaultdict(Counter)
    for r in qtl:
        k = "placed" if r["position_interval"] and r["chromosome"] and not r["placement"] else "other assembly" if r["placement"] else "chromosome only" if r["chromosome"] else "no position"
        state[k] += 1
        note[k][r["placement"][:60] or "(no placement note)"] += 1
    write(f"{site}/record_accounting.csv", ["state", "records", "percent", "commonest_note"],
          [dict(state=k, records=n, percent=f"{100 * n / len(qtl):.1f}", commonest_note=note[k].most_common(1)[0][0]) for k, n in state.most_common()])

    # ---- downloads built from the record tables
    dd = pd.read_csv(f"{a.work}/data/processed/records_deduplicated.tsv", sep="\t", dtype=str, keep_default_na=False)
    _, F = read(f"{site}/downloads/gwas_associations.csv.gz")
    dd[dd.record_type == "GWAS"][F].to_csv(f"{site}/downloads/gwas_associations.csv.gz", index=False)
    pd.read_csv(f"{T}/records_common_axis.tsv", sep="\t", dtype=str, keep_default_na=False).to_csv(f"{site}/downloads/records_on_utx_v2_1.csv.gz", index=False)
    write(f"{site}/downloads/study_support_2mb_windows.csv.gz", read(f"{site}/downloads/study_support_2mb_windows.csv.gz")[1], wins)
    _, AF = read(f"{site}/downloads/qtl_gwas_all_assemblies.csv.gz")
    out = []
    for data, typ in ((qtl, "QTL"), (gwas, "GWAS")):
        for r in data:
            x = lt.get(r.get("lead_record") or r["id"])
            if x:
                out.append({**{k: x.get(k, "") for k in AF[9:]}, "id": r["id"], "type": typ, "name": r["qtl_name"], "trait_category": r["trait"], "trait": r["parameter"],
                            "published_chromosome": r["chromosome"], "published_position": r["position_interval"], "published_assembly": r["ref_genome"], "placement": x["hub_method"]})
    write(f"{site}/downloads/qtl_gwas_all_assemblies.csv.gz", AF, out)

    # ---- numbers quoted on the home, statistics and insights pages
    s = json.load(open(f"{site}/summary.json"))
    tsv = lambda n: pd.read_csv(f"{T}/{n}.tsv", sep="\t").to_dict("records")  # noqa: E731
    core = dd[dd.record_type.isin(["QTL", "GWAS"])]
    s["counts"].update(qtl=len(qtl), gwas_loci=len(gwas), gwas_associations=int((dd.record_type == "GWAS").sum()), metaqtl=len(read(f"{site}/metaqtl.csv")[0]),
                       hotspots=len(new), mqtl_in_hotspots=sum(bool(r["hotspot_id"]) for r in mq), studies_with_data=len(st),
                       loci=int(dd.locus_cluster_id.nunique()), records_unresolved_trait=int((dd.trait_category == "unclassified").sum()),
                       traits=int(dd[dd.trait_category != "unclassified"].trait_harmonized.nunique()), trait_names=int(dd.trait_original.str.strip().str.lower().nunique()))
    cq, cg = Counter(r["trait"] for r in qtl), Counter(r["trait"] for r in gwas)
    s["by_category"] = {k: {"qtl": cq[k], "gwas_loci": cg[k]} for k in s["by_category"]}
    s["by_source"] = {k: int(v) for k, v in dd.groupby("source_db").size().items()}
    s["by_species"] = {k: int(v) for k, v in core[core.species != ""].groupby("species").size().sort_values(ascending=False).head(10).items()}
    s["top_traits"] = {k: int(v) for k, v in core.groupby("trait_harmonized").locus_cluster_id.nunique().sort_values(ascending=False).head(20).items()}
    s.update(per_chromosome=tsv("per_chromosome"), subgenome_bias=tsv("subgenome_bias"), effect_sizes=tsv("qtl_effect_sizes"))
    ins = json.load(open(f"{a.work}/analysis/insights.json"))
    ins["hotspots"].pop("top", None)
    ins["trait_chr"].pop("top", None)
    s["insights"] = ins
    s["top_hotspots"] = [{"id": h["hotspot_id"], "chr": h["chromosome"], "start_mb": round(int(h["start"]) / 1e6, 1), "end_mb": round(int(h["end"]) / 1e6, 1),
                          "studies": int(h["n_studies"])} for h in sorted(new, key=lambda h: -int(h["n_studies"]))[:5]]
    json.dump(s, open(f"{site}/summary.json", "w"), indent=1, default=float)

    # ---- sizes in the download manifest
    m = json.load(open(f"{site}/downloads.json"))
    for f in m["files"]:
        p = f"{site}/{f['path']}"
        if p.endswith((".csv", ".csv.gz")) and os.path.exists(p):
            if os.path.getsize(p) != f["bytes"]:
                t = pd.read_csv(p, dtype=str, low_memory=False)
                f.update(rows=len(t), columns=t.shape[1], bytes=os.path.getsize(p))
    json.dump(m, open(f"{site}/downloads.json", "w"), indent=1)
    print(f"hotspots {len(old)} -> {len(new)}; changed or new: " + ", ".join(f"{h['hotspot_id']} {h['chromosome']}:{h['start_mb']}-{h['end_mb']} Mb" for h in changed))
    print(f"gene intervals {idx['intervals']}; candidate mentions {idx['candidate_gene_mentions']}; studies {len(st)}")


if __name__ == "__main__":
    main()
