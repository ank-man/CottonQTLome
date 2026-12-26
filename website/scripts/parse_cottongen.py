"""Read a CottonGen germplasm export into the pedigree tables.

Input   data/raw/pedigree/cottongen_germplasm.csv

        A MegaSearch germplasm export (cottongen.org, Search Germplasm, all attributes selected),
        206,395 accessions of Gossypium with their species, type, country and, where CottonGen holds
        them, the maternal and paternal parent and the pedigree as the breeder wrote it.

Parents come from the two parent columns when they are filled. Otherwise they are read from the
pedigree string, which cotton breeders write as "A x B" or "A/B", sometimes with the generation
appended ("A x B, BC3F2:3") or the cross bracketed. A string that states no cross - a selection, a
collection note, a plant introduction number - yields no parents rather than a guess.

Output  data/raw/pedigree/cottongen_lines.csv, cottongen_edges.csv
"""
import csv, re, sys
from collections import Counter
from pathlib import Path

csv.field_size_limit(10 ** 9)
ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'data/raw/pedigree/cottongen_germplasm.csv'
OUT = ROOT / 'data/raw/pedigree'

# what the pedigree field says when it records no cross
NOT_A_CROSS = re.compile(
    r'^(unknown|n/?a|none|not (?:known|available|recorded)|landrace|wild|selection|sel\.?|'
    r'collected|collection|introduction|pi \d+|accession|see |various|mixed|unimproved)\b', re.I)
# the generation or method that can trail a cross
TRAILER = re.compile(r',\s*(?:BC\d|F\d|S\d|bulk|single plant|sel\.|selection|derived|backcross)\b.*$', re.I)
SEP = re.compile(r'\s+(?:x|X|×)\s+|\s*//\s*|\s*/\s*')


def clean(v) -> str:
    return re.sub(r'\s+', ' ', str(v or '')).strip().strip('"')


def strip_outer(s: str) -> str:
    while len(s) > 1 and s[0] == '(' and s[-1] == ')' and s.count('(') == s.count(')'):
        s = s[1:-1].strip()
    return s


def parents_from_pedigree(ped: str):
    """Two parents from a cross written in the breeders' notation, or []."""
    p = strip_outer(TRAILER.sub('', clean(ped)))
    if not p or NOT_A_CROSS.match(p):
        return []
    # split on the first separator that sits outside brackets
    depth, cut, seplen = 0, -1, 0
    i = 0
    while i < len(p):
        ch = p[i]
        if ch in '([':
            depth += 1
        elif ch in ')]':
            depth -= 1
        elif depth == 0:
            m = SEP.match(p, i)
            if m:
                cut, seplen = i, m.end() - i
                break
        i += 1
    if cut < 0:
        return []
    a, b = strip_outer(p[:cut].strip()), strip_outer(p[cut + seplen:].strip())
    if not a or not b or len(a) > 60 or len(b) > 60:
        return []
    if a.lower() == b.lower():
        return []
    return [a, b]


def main():
    if not SRC.exists():
        raise SystemExit(f'{SRC} not found')
    # The export repeats an accession once per alias and publication, so the rows are merged first:
    # for each field the first non-empty value wins, which recovers parents stated on a later row.
    merged = {}
    order = []
    nrows = 0
    FIELDS = ['Species', 'Type', 'Country', 'Accession', 'GRIN ID',
              'Maternal Parent of', 'Paternal Parent of', 'Pedigree']
    with SRC.open(encoding='utf-8', errors='replace', newline='') as fh:
        for r in csv.DictReader(fh):
            nrows += 1
            name = clean(r.get('Name'))
            if not name:
                continue
            cur = merged.get(name)
            if cur is None:
                merged[name] = cur = {}
                order.append(name)
            for f in FIELDS:
                v = clean(r.get(f))
                if v and not cur.get(f):
                    cur[f] = v

    lines, edges = [], []
    stat = Counter()
    for name in order:
        r = merged[name]
        mum, dad = r.get('Maternal Parent of', ''), r.get('Paternal Parent of', '')
        ped = r.get('Pedigree', '')
        how = ''
        if mum and dad:
            par, how = [mum, dad], 'parent fields'
        elif mum or dad:
            par, how = [mum or dad], 'one parent field'
        else:
            par = parents_from_pedigree(ped)
            how = 'parsed from the pedigree string' if par else ''
        stat[how or 'no parents'] += 1
        if not par:
            continue
        lines.append({
            'line': name, 'species': r.get('Species', ''), 'type': r.get('Type', ''),
            'country': r.get('Country', ''), 'accession': r.get('Accession', ''),
            'grin_id': r.get('GRIN ID', ''), 'pedigree': ped, 'parent_source': how,
            'parent1': par[0], 'parent2': par[1] if len(par) > 1 else '',
        })
        for pp in par:
            edges.append({'line': name, 'parent': pp, 'source': 'CottonGen germplasm export'})

    with (OUT / 'cottongen_lines.csv').open('w', newline='') as fh:
        w = csv.DictWriter(fh, fieldnames=list(lines[0]))
        w.writeheader(); w.writerows(lines)
    with (OUT / 'cottongen_edges.csv').open('w', newline='') as fh:
        w = csv.DictWriter(fh, fieldnames=['line', 'parent', 'source'])
        w.writeheader(); w.writerows(edges)

    print(f'{nrows:,} rows merged into {len(order):,} accessions')
    for k, v in stat.most_common():
        print(f'  {k}: {v:,}')
    print(f'wrote cottongen_lines.csv ({len(lines):,}) and cottongen_edges.csv ({len(edges):,})')
    print('  countries:', Counter(x['country'] for x in lines if x['country']).most_common(8))


if __name__ == '__main__':
    main()
