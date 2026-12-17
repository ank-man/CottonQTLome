#!/usr/bin/env python3
"""Links from CottonQTLome genes to PGDD 2.0 (Plant Genome Duplication Database, chibba.agtec.uga.edu).

PGDD's genome "Goshi" is G. hirsutum TM-1 UTX v2.1 (JGI Gohir annotation) on the same coordinates, gene ids
Goshi_<Gohir id>.<transcript>. A PGDD locus page needs the exact transcript suffix (.1 for most genes, not all),
read here from PGDD's own Goshi gene table (the MCScanX GFF of one Goshi pair); only exceptions are stored.
Output: website/public/data/genes/pgdd_goshi.json {"suffix": {id: n}, "missing": [...], "n": linked}"""
import json, re, glob, pathlib, urllib.request
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'website/public/data/genes/pgdd_goshi.json'
URL = 'https://chibba.agtec.uga.edu/dotplot-app/assets/files/Goshi_Gra.gff'
pgdd = {}
for line in urllib.request.urlopen(URL, timeout=300).read().decode().splitlines():
    f = line.split('\t')
    if len(f) >= 4:
        m = re.match(r'Goshi_(Gohir\.\w+?)\.(\d+)$', f[1])
        if m:
            pgdd.setdefault(m.group(1), int(m.group(2)))
ours = set()
for p in glob.glob(str(ROOT / 'website/public/data/genes/chr/*.json')):
    ours |= {r[0] for r in json.loads(pathlib.Path(p).read_text())}
missing = sorted(ours - set(pgdd))
assert len(missing) < 0.01 * len(ours), f'{len(missing)} genes not in PGDD Goshi'
OUT.write_text(json.dumps({'genome': 'Goshi', 'site': 'https://chibba.agtec.uga.edu', 'n': len(ours) - len(missing),
                           'suffix': {g: n for g, n in pgdd.items() if g in ours and n != 1}, 'missing': missing}, separators=(',', ':')))
print(f'{len(ours) - len(missing):,} of {len(ours):,} genes in PGDD Goshi; {sum(1 for g in ours if pgdd.get(g, 1) != 1):,} non-.1 transcripts')
