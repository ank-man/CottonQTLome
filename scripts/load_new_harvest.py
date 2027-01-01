#!/usr/bin/env python3
"""Add the newly mined loci (data/curated/new_harvest/cotton_{loci,studies}.csv) to the site tables.

    python3 scripts/load_new_harvest.py [--site website/public/data] [--processed OUT.tsv] [--lifted OUT.tsv]

Run after export_site_data.py. It can be run again at any time: the records it added earlier (ids CNH#####, from the
harvest's locus number) are removed first.

- Most of these papers are already in the database, so every harvested row is compared with the records of the same paper
  in data/processed/records_all.tsv (marker, position, locus name, trait and published statistics). A row that is there is
  not added again. Where the site's row has an empty position, marker, assembly or chromosome, the published value fills it;
  a value that is present is never changed.
- COT014: 404 association rows had been dropped as duplicates because their positions were missing; they are added back.
- COT001: the QTL this meta-analysis compiled from earlier papers are marked "compiled from earlier papers".
- Map positions (TM-1 UTX v2.1) come from the anchor maps of scripts/liftover.py only. A position on an assembly the paper
  does not name, or that has no anchor map, keeps its published form and is not drawn.
--processed writes records_deduplicated.tsv with the same changes; --lifted does so for coordinates_lifted.tsv.
"""
import argparse
import csv
import math
import os
import re
import sys
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import harmonize as H                      # noqa: E402
from liftover import AnchorMap, LO         # noqa: E402

csv.field_size_limit(10 ** 9)
PFX = "CNH"
HARV = f"{ROOT}/data/curated/new_harvest"
LABEL = {"fiber quality": "Fiber quality", "yield": "Yield", "plant architecture": "Plant architecture", "phenology": "Phenology",
         "morphology": "Morphology", "biotic stress": "Biotic stress", "abiotic stress": "Abiotic stress", "seed quality": "Seed quality",
         "physiology": "Physiology", "growth and vigor": "Growth and vigor", "fertility": "Fertility", "unclassified": "Unclassified"}
# assembly named by the paper -> (text shown, anchor map or None)
ASM = {"COT002": ("G. hirsutum TM-1 CRI v1", "Gh_CRI_v1"), "COT003": ("G. hirsutum TM-1 ZJU v2.1", "Gh_ZJU_v2.1"),
       "COT009": ("G. barbadense 3-79 HAU (Wang et al. 2019)", None), "COT010": ("G. hirsutum TM-1 NAU-NBI v1.1", "Gh_NAU_v1.1"),
       "COT013": ("G. hirsutum NDM8", None), "COT014": ("G. hirsutum TM-1 CRI v1", "Gh_CRI_v1")}
STATKEYS = ("neg_log10_p", "lod", "r2_pct")
COMPILED = "compiled from earlier papers"


def read(p, d=","):
    with open(p, newline="", encoding="utf-8") as f:
        r = csv.DictReader(f, delimiter=d)
        return list(r), r.fieldnames


def write(p, fields, rows, d=","):
    with open(p, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fields, delimiter=d, extrasaction="ignore", lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def nums(s):
    s = (s or "").replace(",", "").replace("\u2212", "-")
    return [float(re.sub(r"\s*[x\u00d7]\s*10\s*", "e", m))
            for m in re.findall(r"\d+\.?\d*(?:\s*[x\u00d7]\s*10\s*-?\d+|[eE][-+]?\d+)?", s)]


def logp(s):
    return [x if x >= 1 else -math.log10(x) for x in nums(s) if x > 0]


def bps(s):
    return {int(x) for x in re.findall(r"\d{4,9}", (s or "").replace(",", ""))}


def near(a, b):
    return abs(a - b) <= 0.011 * max(abs(a), abs(b), 1e-12)


def fmt(x):
    return "" if x is None else f"{x:.2f}".rstrip("0").rstrip(".") if abs(x) >= 0.01 else f"{x:.2e}"


def squash(s):
    return re.sub(r"\s+", "", s or "")


anchors, lengths, renames = {}, defaultdict(dict), {}
for r in read(f"{LO}/chromosome_lengths.tsv", "\t")[0]:
    lengths[r["assembly"]][r["chromosome"]] = int(r["length_bp"])


def to_utx(key, c, a, b):
    """(chromosome, start, end) on UTX v2.1 when both ends lie between agreeing anchors, else None."""
    if not key or not c or a > lengths[key].get(c, 0) or b > lengths[key].get(c, 0):
        return None
    if key not in anchors:
        anchors[key] = AnchorMap(f"{LO}/{key}.anchors.tsv", reverse=True)
        m = {x["name_in_file"]: x["aligns_to"] for x in read(f"{LO}/{key}.identity.tsv", "\t")[0]}
        renames[key] = m if len(set(m.values())) == len(m) else {}
    c = renames[key].get(c, c)
    p, q = anchors[key].point(c, a), anchors[key].point(c, b)
    if not p or not q or p[0] != q[0] or not (p[2] == q[2] == "interpolated"):
        return None
    lo, hi = sorted((p[1], q[1]))
    if lo <= 0 or hi > lengths["Gh_UTX_v2.1"][p[0]] or (b > a and not 1 / 3 <= (hi - lo + 1) / (b - a + 1) <= 3):
        return None
    return p[0], lo, hi


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", default=f"{ROOT}/website/public/data")
    ap.add_argument("--processed")
    ap.add_argument("--lifted")
    a = ap.parse_args()
    harvest, _ = read(f"{HARV}/cotton_loci.csv")
    studies = {s["study_id"]: s for s in read(f"{HARV}/cotton_studies.csv")[0]}
    pm, dm = {s["pmid"]: k for k, s in studies.items()}, {s["doi"].lower(): k for k, s in studies.items()}
    old = defaultdict(list)
    with open(f"{ROOT}/data/processed/records_all.tsv", newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f, delimiter="\t"):
            k = pm.get(r["pmid"]) or dm.get(r["doi"].lower())
            if k and not r["record_id"].startswith(PFX):
                old[k].append(r)
    qtl, QF = read(f"{a.site}/qtl.csv")
    gwas, GF = read(f"{a.site}/gwas.csv")
    meta, MF = read(f"{a.site}/metaqtl.csv")
    qtl = [r for r in qtl if not r["id"].startswith(PFX)]
    gwas = [r for r in gwas if not r["id"].startswith(PFX)]
    n0 = (len(qtl), len(gwas), len(meta))
    site = {r["id"]: r for r in qtl + meta}

    skip, added, filled, place = Counter(), Counter(), Counter(), Counter()
    cand = []                                  # (harvest row, derived values, matched record)
    used = set()
    prepared = defaultdict(list)
    for k, v in old.items():
        for x in v:
            ps = set().union(*(bps(str(int(float(x[c]))) if x[c] else "") for c in ("phys_start", "phys_end")))
            prepared[k].append((x, ps | bps(x["lead_marker"]) | bps(x["flanking_markers"])))
    for r in harvest:
        sid = r["study_id"]
        c = H.std_chromosome(r["chromosome"]) or ""
        # Table 1 gives the range over environments of associations listed one by one in Tables S4-S6 (S6 is on the site)
        if sid == "COT014" and not r["source"].startswith("Table S"):
            skip["summary row of associations listed singly in the same paper"] += 1
            continue
        hp = set().union(*(bps(r[x]) for x in ("start_bp", "end_bp", "peak_bp"))) | (bps(r["marker"]) if re.search(r"\d{5}", r["marker"]) else set())
        st = {"neg_log10_p": logp(r["p_value"]), "lod": nums(r["lod"]), "r2_pct": nums(r["pve"])}
        best = None
        for i, (x, op) in enumerate(prepared[sid]):
            if c and x["chromosome"] and x["chromosome"] != c:
                continue
            agree = dis = 0
            for key, v in st.items():
                if v and x[key]:
                    y = float(x[key])
                    ok = any(near(y, z) or (key == "r2_pct" and near(y, 100 * z)) for z in v) or min(v) - .01 <= y <= max(v) + .01
                    agree, dis = agree + ok, dis + (not ok)
            if dis:
                continue
            phys, name, trait = bool(hp & op), bool(x["qtl_name"] and squash(x["qtl_name"]) == squash(r["locus_name"])), x["trait_original"] == r["trait_original"]
            if ((phys and (agree or not any(x[z] and st[z] for z in st))) or agree >= 2 or (agree and (name or trait))
                    or (name and not any(st.values())) or (sid == "COT006" and r["marker"] and x["lead_marker"] == r["marker"])):
                score = ((sid, i) not in used, phys, agree, name, trait, x["record_id"] in site, x["duplicate_of"] == "")
                if best is None or score > best[0]:
                    best = (score, i)
        hit = None
        if best and (best[0][0] or sid != "COT014"):
            used.add((sid, best[1]))
            hit = prepared[sid][best[1]][0]
            if sid == "COT014" and hit["record_id"] not in site:
                hit = None                     # dropped from the site as a false duplicate: added back
        s, e, p = (next(iter(nums(r[x])), None) for x in ("start_bp", "end_bp", "peak_bp"))
        if sid == "COT003" and not s:           # "Flanking markers give the interval on the named assembly"
            m = re.fullmatch(r"([AD]\d\d)_(\d+)-([AD]\d\d)_(\d+)", r["marker"].strip())
            if m and m[1] == m[3] == c:
                s, e = float(m[2]), float(m[4])
        lo, hi = (min(s, e), max(s, e)) if s and e else (p or s, p or s)
        lo, hi = (int(lo), int(hi)) if lo else (None, None)
        text, key = ASM.get(sid, ("not stated", None))
        cand.append(dict(r=r, sid=sid, c=c, lo=lo, hi=hi, st=st, asm=text if lo or sid in ASM else "", utx=to_utx(key, c, lo, hi) if lo else None, hit=hit))

    # loci: same paper, trait and chromosome within 500 kb
    groups = defaultdict(list)
    for x in cand:
        groups[(x["sid"], x["r"]["trait"], x["c"]) if x["lo"] else ("single", x["r"]["locus_id"], "")].append(x)
    n_loc = 0
    for k in sorted(groups):
        last = None
        for x in sorted(groups[k], key=lambda y: y["lo"] or 0):
            if last is None or x["lo"] - last > 500_000:
                n_loc += 1
            last = max(last or 0, x["hi"] or 0)
            x["locus"] = f"NL{n_loc:05d}"

    updates, new_records, lifted = {}, [], []
    for x in cand:
        r, sid, st, sd = x["r"], x["sid"], x["st"], studies[x["sid"]]
        pos = "" if x["lo"] is None else str(x["lo"]) if x["lo"] == x["hi"] else f"{x['lo']}-{x['hi']}"
        u = x["utx"]
        why = ("" if u or not pos else
               f"published on {x['asm']}, which the site cannot convert, so it is not placed on TM-1 UTX v2.1" if sid in ASM and not ASM[sid][1] else
               "no clean alignment of this position to TM-1 UTX v2.1, so it is not placed" if sid in ASM else
               "the paper does not name its assembly version, so it is not placed on TM-1 UTX v2.1")
        markers = r["marker"].strip()
        pr = dict(map_bp=str((u[1] + u[2]) // 2) if u else "", map_chr=u[0] if u else "", map_method="aligned" if u else "")
        if x["hit"]:
            rid = x["hit"]["record_id"]
            skip["already on the site"] += 1
            t = site.get(rid)
            if t is None or rid in updates:
                continue
            if t in meta:
                continue
            ch = {}
            if sid in ("COT013", "COT014", "COT016"):      # rows stored without chromosome, position or marker
                if not t["chromosome"] and x["c"]:
                    ch["chromosome"] = x["c"]
                if pos and (not t["position_interval"] or t.get("locus_id") == x["locus"]):
                    ch.update(position_interval=pos, position_unit="bp", ref_genome=x["asm"], locus_id=x["locus"], placement=why, **pr)
                    if not re.search(r"\w", t["associated_markers"]) or t["associated_markers"] == "--; --":
                        ch["associated_markers"] = markers
            ch = {k: v for k, v in ch.items() if t.get(k, "") != v}
            if ch:
                t.update(ch)
                filled[sid] += 1
                place[f"{sid} filled, on the map"] += bool(u and "map_bp" in ch)
            if sid in ("COT013", "COT014", "COT016"):
                updates[rid] = {}              # unplaceable positions stay out of the hotspot analysis
                if pos and t["locus_id"] == x["locus"]:
                    updates[rid].update(locus_cluster_id=x["locus"])
                    if u:
                        updates[rid].update(lead_marker=markers, ref_genome=x["asm"], chromosome=x["c"], phys_start=str(x["lo"]), phys_end=str(x["hi"]))
                        lifted.append((rid, x))
            continue
        rid = PFX + r["locus_id"].rsplit("_L", 1)[1].zfill(5)
        is_gwas = r["record_type"] == "GWAS" and sid != "COT014"     # the other rows of COT014 are in qtl.csv
        tname, tcat = H.harmonise_trait(r["trait"])
        pve = max(st["r2_pct"]) if len(st["r2_pct"]) else None
        if pve is not None and pve <= 1 and sid in ("COT014",):
            pve *= 100
        nlp = max(st["neg_log10_p"]) if st["neg_log10_p"] else None
        cm = r["position_cM"].strip()
        name = r["locus_name"].strip()
        sub = {"BSA": "bulked segregant region", "fine-mapped locus": "fine-mapped locus", "GWAS region": "GWAS region"}.get(r["record_type"], "")
        if sid == "COT009":
            sub = "GWAS interval (200 kb around the lead SNPs)"
        elif sid == "COT014":
            sub = "GWAS association"
        elif sid == "COT016":
            sub = f"detected by {r['method'].strip()}"
        row = dict(id=rid, species=re.sub(r"\s*\(.*", "", r["species"]).strip(), trait=LABEL[tcat], parameter=tname, trait_original=r["trait_original"].strip() or r["trait"].strip(),
                   qtl_name=name[:70], chromosome=x["c"], position_interval=pos or cm, position_unit="bp" if pos else "cM" if cm else "",
                   ref_genome=x["asm"], associated_markers=markers[:120], lod=fmt(st["lod"][0]) if st["lod"] else "", pve=fmt(pve),
                   neg_log10_p=fmt(nlp), candidate_gene=r["candidate_gene"].strip()[:120], cross="", population=r["population"].strip()[:80],
                   environment=r["environment"].strip()[:40], reference=f"{sd['first_author'].split()[0]} {sd['year']}", doi=f"https://doi.org/{sd['doi']}",
                   source="Literature", evidence="auto-extracted", locus_id=x["locus"], hotspot_id="", subtype=sub, placement=why, **pr)
        if is_gwas:
            row.update(n_associations="1", n_studies="1", lead_record=rid)
            row["locus_id"] = rid
            gwas.append(row)
        else:
            qtl.append(row)
        added[sid] += 1
        place["added, on the map"] += bool(u)
        if u:
            lifted.append((rid, x))
        new_records.append(dict(
            record_id=rid, record_type="GWAS" if is_gwas else "QTL", source_db="Literature", source_dataset=sd["pmcid"] or sd["doi"],
            source_record_id=f"{sd['pmcid']}|{r['source']}|{r['locus_id']}", qtl_name=name, trait_original=row["trait_original"], trait_harmonized=tname,
            trait_category=tcat, species=row["species"], genome_group="AD", chromosome=x["c"], ref_genome=x["asm"], phys_start=str(x["lo"]) if u else "",
            phys_end=str(x["hi"]) if u else "", lead_marker=markers, lod=str(st["lod"][0]) if st["lod"] else "", r2_pct=str(pve) if pve is not None else "",
            neg_log10_p=str(nlp) if nlp else "", candidate_genes=r["candidate_gene"], population=r["population"], environment=r["environment"],
            pmid=sd["pmid"], doi=sd["doi"], year=sd["year"], first_author=sd["first_author"].split()[0],
            citation=f"{sd['first_author']} et al. {sd['title']}. {sd['journal']}. {sd['year']}", n_source_rows="1", trait_resolved="0" if tcat == "unclassified" else "1",
            record_subtype=sub, locus_cluster_id=row["locus_id"], cluster_basis="physical (same paper and trait, <= 500 kb)" if x["lo"] else "unplaced (no comparable coordinates)",
            stat_note=(f"{why}; published position {x['c']}:{pos}" if why else "")))

    compiled = {x["record_id"] for x in old["COT001"] if "mmc1.xlsx" in x["source_record_id"]}
    n_comp = 0
    for r in meta:
        if r["id"] in compiled:
            r["evidence"] = COMPILED
            n_comp += 1
    ids = [r["id"] for r in qtl + gwas + meta]
    assert len(set(ids)) == len(ids), "duplicate ids"
    write(f"{a.site}/qtl.csv", QF, qtl)
    write(f"{a.site}/gwas.csv", GF, gwas)
    write(f"{a.site}/metaqtl.csv", MF, meta)

    if a.processed:
        src = f"{ROOT}/data/processed/records_deduplicated.tsv"
        with open(src, newline="", encoding="utf-8") as f, open(a.processed + ".tmp", "w", newline="", encoding="utf-8") as o:
            rd = csv.DictReader(f, delimiter="\t")
            w = csv.DictWriter(o, rd.fieldnames, delimiter="\t", extrasaction="ignore", restval="", lineterminator="\n")
            w.writeheader()
            for r in rd:
                if not r["record_id"].startswith(PFX):
                    w.writerow({**r, **updates.get(r["record_id"], {})})
            w.writerows(new_records)
        os.replace(a.processed + ".tmp", a.processed)
    if a.lifted:
        rows, LF = read(f"{ROOT}/analysis/tables/coordinates_lifted.tsv", "\t")
        mine = {i for i, _ in lifted}
        keys = [c[:-4] for c in LF if c.endswith("_chr")]
        fwd = {k: AnchorMap(f"{LO}/{k}.anchors.tsv") for k in keys if k != "Gh_UTX_v2.1"}
        rows = [r for r in rows if r["record_id"] not in mine and not r["record_id"].startswith(PFX)]
        for i, x in lifted:
            u, src = x["utx"], ASM[x["sid"]][1]
            z = dict.fromkeys(LF, "")
            z.update(record_id=i, ref_genome=x["asm"], source_assembly=src, chromosome=x["c"], start=x["lo"], end=x["hi"], hub_method="lifted")
            for k in keys:
                if k == "Gh_UTX_v2.1":
                    t = u
                elif k == src:
                    t = (x["c"], x["lo"], x["hi"])
                else:
                    p, q = fwd[k].point(u[0], u[1]), fwd[k].point(u[0], u[2])
                    t = (p[0], *sorted((p[1], q[1]))) if p and q and p[0] == q[0] and p[1] > 0 and q[1] > 0 and max(p[1], q[1]) <= lengths[k].get(p[0], 0) else None
                if t:
                    z.update({f"{k}_chr": t[0], f"{k}_start": t[1], f"{k}_end": t[2]})
            rows.append(z)
        write(a.lifted, LF, rows, "\t")
    print(f"harvest {len(harvest)} = added {sum(added.values())} {dict(added)} + skipped {sum(skip.values())} {dict(skip)}")
    print(f"qtl {n0[0]} -> {len(qtl)}; gwas loci {n0[1]} -> {len(gwas)}; meta-QTL {n0[2]} -> {len(meta)}; marked compiled {n_comp}")
    print("existing rows completed", dict(filled), "|", dict(place))


if __name__ == "__main__":
    main()
