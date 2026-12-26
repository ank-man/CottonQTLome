"""Parse Bulletin 1155 (Bowman, Gutierrez, Percy, Calhoun & May 2006, Mississippi Agricultural and
Forestry Experiment Station) into a cotton pedigree table.

Table 1 (pp. 5-19)  identification: ref no, cultivar, experimental designation, PVP no, CS reg no, year, originator
Table 2 (pp. 20-34) pedigrees of the released cultivars: ref no, cultivar, pedigree string, notes
Table 3 (pp. 35-41) pedigrees of the breeding lines and obsolete cultivars cited in Table 2

Pedigree strings use the breeders' slash notation: A/B is a cross, // and /3/ mark the order in
which crosses were made (the highest-numbered slash is the last cross). Parents are resolved by
splitting on the highest-order separator, which is what the notation means.
"""
import csv, json, re, sys
from pathlib import Path
from pypdf import PdfReader

HERE = Path(__file__).resolve().parent
PDF = HERE / 'b1155.pdf'
OUT = HERE / 'out'
OUT.mkdir(exist_ok=True)

reader = PdfReader(str(PDF))
pages = [(reader.pages[i].extract_text() or '') for i in range(len(reader.pages))]

HEADER = re.compile(r'^(Mississippi Agricultural|Pedigrees of Upland|Table \d|Ref\. no|name |Strain/cultivar|'
                    r'no reg|or owner|for pedigree)')
RUNNING = re.compile(r'Pedigrees of Upland and Pima Cotton Cultivars|Mississippi Agricultural and Forestry')


def lines(a, b):
    """Yield (section, line). The bulletin numbers upland and pima cultivars separately and the
    pima heading is not in the extracted text, so the switch is detected from the ref numbers
    running backwards (633 -> 13)."""
    sec = 'Upland'
    prev = 0
    for i in range(a, b + 1):
        for l in pages[i].split('\n'):
            l = l.strip()
            if re.match(r'^Upland Cotton\b', l):
                sec = 'Upland'; continue
            if re.match(r'^Pima Cotton\b', l):
                sec = 'Pima'; continue
            l = re.sub(r'^\d{1,3}\s+(?=Pedigrees of Upland|Mississippi Agricultural)', '', l)
            if RUNNING.search(l):
                continue
            if l and not HEADER.match(l) and not re.fullmatch(r'\d+', l):
                m = re.match(r'^(\d{1,3})\s', l)
                if m:
                    n = int(m.group(1))
                    if n < prev - 50:
                        sec = 'Pima'
                    prev = n
                yield sec, l


# ---------------------------------------------------------------- Table 1: year and originator
ident = {}
cur = None
for sec, l in lines(5, 19):
    m = re.match(r'^(\d{1,3})\s+(.+)$', l)
    if m:
        ref, rest = int(m.group(1)), m.group(2)
        year = None
        ym = re.search(r'\b(19[6-9]\d|200[0-5])\b', rest)
        if ym:
            year = int(ym.group(1))
        # the originator is what follows the year, or the tail after the identifiers
        orig = rest[ym.end():].strip() if ym else ''
        orig = re.split(r'\s{2,}|  ', orig)[0].strip(' ,')
        name = re.split(r'\s{2,}', rest)[0]
        # cultivar name ends before an experimental designation or a PVP number
        name = re.split(r'\s+(?=\d{7}\b)|\s+(?=CV-\d)', name)[0].strip()
        key = (sec, ref)
        ident[key] = {'ref': ref, 'section': sec, 'cultivar': name, 'raw': rest, 'year': year, 'originator': orig[:80]}
        cur = key
    elif cur and ident[cur]['originator'] == '':
        ident[cur]['originator'] = l[:80]

# ---------------------------------------------------------------- Table 2: pedigrees of cultivars
ped, cur = {}, None
for sec, l in lines(20, 34):
    m = re.match(r'^(\d{1,3})\s+(.+)$', l)
    if m:
        ref, rest = int(m.group(1)), m.group(2)
        key = (sec, ref)
        ped[key] = {'ref': ref, 'section': sec, 'text': rest}
        cur = key
    elif cur:
        ped[cur]['text'] += ' ' + l

# ---------------------------------------------------------------- Table 3: ancestors
anc, cur = {}, None
for _sec, l in lines(35, 41):
    # "Name  pedigree  notes  source" - no ref numbers here
    if re.match(r'^[A-Za-z0-9]', l) and len(l) > 4:
        anc[len(anc)] = {'text': l}
        cur = len(anc) - 1
    elif cur is not None:
        anc[cur]['text'] += ' ' + l

print(f'Table 1 rows {len(ident)} · Table 2 rows {len(ped)} · Table 3 lines {len(anc)}')

# ---------------------------------------------------------------- split name / pedigree / notes
NO_INFO = re.compile(r'no information|not available|unknown parentage', re.I)


def word_prefix(a, b):
    """Longest common prefix of two strings, cut back to a word boundary."""
    n = 0
    while n < len(a) and n < len(b) and a[n] == b[n]:
        n += 1
    cut = a[:n]
    if n < len(a) and n < len(b) and not a[n:n + 1].isspace():
        cut = cut[:cut.rfind(' ')] if ' ' in cut else ''
    return cut.strip()


# Every word prefix of a Table 1 row is a candidate cultivar name; the true name is one of them,
# because that table also begins with the name. Matching the longest candidate that a Table 2 row
# starts with avoids having to pair the two tables by reference number, which they do not share
# reliably once the pima series begins.
VOCAB = set()
for _d in ident.values():
    _cut = re.split(r'\s(?=\d{7}\b|CV-\d|US Patent|(?:19[6-9]\d|200[0-5])\b)', _d['raw'])[0]
    _w = _cut.split()
    for _n in range(1, min(len(_w), 8) + 1):
        VOCAB.add(' '.join(_w[:_n]))


def split_row(key, text):
    """The row reads: <cultivar name> <pedigree string> [notes].

    Table 1 and Table 2 both begin with the cultivar name, so the name is their common prefix;
    that is steadier than guessing where the name ends inside one row."""
    cand = [v for v in VOCAB if text.startswith(v) and (len(text) == len(v) or text[len(v)] == ' ')]
    name = max(cand, key=len) if cand else ''
    if len(name) < 2:
        name = word_prefix(text, ident.get(key, {}).get('raw', ''))
    rest = text[len(name):].strip() if name and text.startswith(name) else text
    if not name:
        m = re.search(r'\s(?=(?:Sel\.|Sib\.|[A-Za-z0-9().\- ]{0,30}/))', text)
        if m:
            name, rest = text[:m.start()].strip(), text[m.start():].strip()
    if NO_INFO.search(rest):
        return name, '', rest.strip()
    # notes start at the first of these cues
    m = re.search(r'\s(?=(?:[A-Za-z0-9 .\-]{1,24}=)|(?:See parents)|(?:\(?Table \d\)?)|(?:in Table)|(?:Fig\. \d\d?)|(?:No additional)|(?:Selected for))', rest)
    if m:
        return name, rest[:m.start()].strip(), rest[m.start():].strip()
    return name, rest.strip(), ''


NOTE_CUE = re.compile(r'\s(?:\(|From |Selected |Sel\. from|No additional|See |in Table|Table \d|=|;|Multiline|Sib\. of)')


def clean_parent(x):
    """Trim a parent name where the bulletin's note text has run into it."""
    x = NOTE_CUE.split(x.strip(), 1)[0]
    x = re.sub(r'\s*\*\s*\d+$', '', x)          # backcross counts: "Acala Maxxa *6"
    x = x.strip(" ,;.")
    # the two PDF columns sometimes run together and repeat the name: "Pima 79-106 Pima 79-106"
    half = len(x) // 2
    if len(x) > 6 and x[:half].strip() == x[half:].strip():
        x = x[:half].strip()
    return x


def parents(pedigree):
    """Split a breeders' slash pedigree into its two parents at the last cross made.

    '/n/' beats '//' beats '/'. A selection ("Sel. X", "Sib. X") has one parent, not two, and is
    returned as a single name. Returns [] when the notation resolves to no parent at all.
    """
    p = pedigree.strip().rstrip(';').strip()
    if not p or NO_INFO.search(p):
        return []
    m = re.match(r'^(?:Se[l1]\.|Sib\.|Selection of|Reselection of|Mass sel\.? of|Sel\. from)\s+(.+)$', p, re.I)
    if m:
        one = clean_parent(m.group(1))
        return [one] if one and len(one) < 60 else []
    for sep in [f'/{n}/' for n in range(9, 2, -1)] + ['//', '/']:
        if sep in p:
            a, _, b = p.partition(sep)
            a, b = a.strip(), b.strip()
            a, b = clean_parent(a), clean_parent(b)
            if a and b and len(a) < 60 and len(b) < 60:
                return [a, b]
    return []


rows, edges = [], []
for key, d in sorted(ped.items(), key=lambda kv: (kv[0][0], kv[0][1])):
    name, pedigree, notes = split_row(key, d['text'])
    if not name:
        continue
    ref = d['ref']
    i = ident.get(key, {})
    par = parents(pedigree)
    rows.append({
        'ref': ref, 'section': d['section'], 'cultivar': name, 'pedigree': pedigree, 'notes': notes,
        'year': i.get('year') or '', 'originator': i.get('originator') or '',
        'parent1': par[0] if par else '', 'parent2': par[1] if len(par) > 1 else '',
        'species': 'Gossypium barbadense' if d['section'] == 'Pima' else 'Gossypium hirsutum',
    })
    rel = 'selection' if len(par) == 1 else 'cross'
    for p in par:
        edges.append({'line': name, 'parent': p, 'relation': rel, 'source': 'MAFES Bulletin 1155 Table 2'})

# ancestors from Table 3
anc_rows = []
for d in anc.values():
    t = d['text']
    m = re.search(r'\s(?=(?:[A-Za-z0-9().\- ]{0,30}/))', t)
    if not m:
        continue
    name, rest = t[:m.start()].strip(), t[m.start():].strip()
    if not name or len(name) > 45:
        continue
    m2 = re.search(r'\s(?=(?:Fig\. \d)|(?:\(Table \d\))|(?:[A-Za-z]+ & )|(?:[A-Z][a-z]+ et al)|(?:[A-Z]\. [A-Z][a-z]+/PC))', rest)
    pedigree = (rest[:m2.start()] if m2 else rest).strip()
    par = parents(pedigree)
    anc_rows.append({'line': name, 'pedigree': pedigree,
                     'parent1': par[0] if par else '', 'parent2': par[1] if len(par) > 1 else ''})
    rel = 'selection' if len(par) == 1 else 'cross'
    for p in par:
        edges.append({'line': name, 'parent': p, 'relation': rel, 'source': 'MAFES Bulletin 1155 Table 3'})

with open(OUT / 'cultivars.csv', 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0]))
    w.writeheader(); w.writerows(rows)
with open(OUT / 'ancestors.csv', 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(anc_rows[0]))
    w.writeheader(); w.writerows(anc_rows)
with open(OUT / 'edges.csv', 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=['line', 'parent', 'relation', 'source'])
    w.writeheader(); w.writerows(edges)

both = sum(1 for r in rows if r['parent1'] and r['parent2'])
one = sum(1 for r in rows if r['parent1'] and not r['parent2'])
print(f"cultivars {len(rows)}: both parents {both}, one parent (selection) {one}, none {len(rows)-both-one}")
print(f"ancestors {len(anc_rows)} · edges {len(edges)}")
for r in rows[:6]:
    print(' ', r['ref'], r['cultivar'][:26], '|', r['parent1'][:22], '×', r['parent2'][:22], '|', r['year'])
