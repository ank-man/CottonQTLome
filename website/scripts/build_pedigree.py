"""Turn the published cotton pedigrees into the tables the site reads.

Input   data/raw/pedigree/cultivars.csv   cultivar, pedigree string, parents, year, originator, species
        data/raw/pedigree/ancestors.csv   the breeding lines and obsolete cultivars cited in those pedigrees
        data/raw/pedigree/edges.csv       line -> parent, with the relation (cross or selection)

        Parsed by scripts/parse_b1155.py from Bowman, Gutierrez, Percy, Calhoun and May (2006),
        "Pedigrees of Upland and Pima Cotton Cultivars Released Between 1970 and 2005", Bulletin
        1155, Mississippi Agricultural and Forestry Experiment Station. It is the compilation
        CottonGen's own pedigree collection was built from, and it covers the cultivars released
        in that period together with the older lines standing behind them.

What this does beyond copying the file:

* Folds the spellings that keep one line apart (case, hyphens, spacing, and the breeder
  abbreviations DP/Dp/Deltapine, STV/Stoneville, PM/Paymaster, SG/Sure-Grow), so a parent written
  one way joins the cultivar written another.
* Keeps a selection ("Sel. X") as a one-parent step instead of discarding it; the halving rule
  then passes all of X's ancestry to it, which is what a selection means.
* Drops any edge that would make a line its own ancestor, and says which.
* Walks the graph for depth, descendants and each line's founder composition by the halving rule,
  which gives the coefficient of parentage between any two cultivars.

Outputs (public/data/): pedigree_lines.csv, pedigree_edges.csv, pedigree_founders.csv,
pedigree_contrib.csv, pedigree_decades.csv, pedigree_graph.json, pedigree_summary.json
"""
import csv, json, re, sys
from collections import Counter, defaultdict, deque
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CULT = ROOT / 'data/raw/pedigree/cultivars.csv'
ANC = ROOT / 'data/raw/pedigree/ancestors.csv'
EDGES = ROOT / 'data/raw/pedigree/edges.csv'
CG = ROOT / 'data/raw/pedigree/cottongen_lines.csv'      # CottonGen germplasm export (worldwide)
OUT = ROOT / 'public/data'

BLANK = {'', 'na', 'none', 'nan', 'unknown', '-', '?', 'null', 'missing', 'no information available'}

# The bulletin writes the same breeders' prefixes several ways; folding them makes "DP 90",
# "Dp 90" and "Deltapine 90" one line.
ABBREV = [
    (r'^deltapine\b', 'dp'), (r'^del\b', 'dp'),
    (r'^stoneville\b', 'stv'),
    (r'^paymaster\b', 'pm'),
    (r'^sure ?grow\b', 'sg'),
]


def blank(v) -> bool:
    return v is None or str(v).strip().lower() in BLANK


def clean(v) -> str:
    return re.sub(r'\s+', ' ', str(v or '')).strip()


def key(name: str) -> str:
    """A comparison key: case, punctuation, spacing and the breeder prefixes folded together."""
    k = clean(name).lower().replace('.', ' ').replace('-', ' ').replace('_', ' ')
    k = re.sub(r'\s+', ' ', k).strip()
    for pat, rep in ABBREV:
        k2 = re.sub(pat, rep, k)
        if k2 != k:
            k = k2
            break
    return re.sub(r'\s+', '', k)


# ---------------------------------------------------------------- read
def read_csv(path):
    with open(path, encoding='utf-8', errors='replace', newline='') as fh:
        return list(csv.DictReader(fh))


cult_rows = read_csv(CULT)
cg_rows = read_csv(CG) if CG.exists() else []
anc_rows = read_csv(ANC)
edge_rows = read_csv(EDGES)
print(f'{len(cult_rows):,} released cultivars, {len(anc_rows):,} earlier lines, '
      f'{len(edge_rows):,} parent links from Bulletin 1155')
if cg_rows:
    print(f'{len(cg_rows):,} accessions with parents from the CottonGen germplasm export')

names, parents, origin, spellings = {}, {}, {}, defaultdict(set)
conflict, released, species_of, meta_src = {}, set(), {}, {}
country_of, type_of, source_of = {}, {}, {}


def add(name: str) -> str:
    if blank(name):
        return ''
    k = key(name)
    if not k:
        return ''
    d = clean(name)
    if k not in names or len(d) < len(names[k]):
        names[k] = d
    spellings[k].add(d)
    return k


def set_parents(k, ps):
    ps = [p for p in ps if p and p != k]
    if not ps:
        return
    if k in parents and parents[k] != ps:
        conflict[k] = ' / '.join(names.get(x, x) for x in parents[k])
        return
    parents[k] = ps
    origin[k] = 'both parents reported' if len(ps) == 2 else 'a selection from one parent'


for r in cult_rows:
    k = add(r['cultivar'])
    if not k:
        continue
    released.add(k)
    species_of[k] = r.get('species', '')
    meta_src[k] = {'year': r.get('year', ''), 'originator': r.get('originator', ''),
                   'pedigree': r.get('pedigree', ''), 'notes': r.get('notes', '')}
    set_parents(k, [add(r.get('parent1', '')), add(r.get('parent2', ''))])

for r in anc_rows:
    k = add(r['line'])
    if not k:
        continue
    meta_src.setdefault(k, {'year': '', 'originator': '', 'pedigree': r.get('pedigree', ''), 'notes': ''})
    if k not in parents:
        set_parents(k, [add(r.get('parent1', '')), add(r.get('parent2', ''))])

for r in edge_rows:            # parents with no row of their own still become nodes
    add(r['line']); add(r['parent'])
for k in list(names):
    source_of[k] = 'MAFES Bulletin 1155'

for r in cg_rows:
    k = add(r['line'])
    if not k:
        continue
    source_of.setdefault(k, 'CottonGen germplasm')
    if r.get('country'):
        country_of.setdefault(k, r['country'])
    if r.get('type'):
        type_of.setdefault(k, r['type'])
    if r.get('species') and k not in species_of:
        species_of[k] = r['species']
    meta_src.setdefault(k, {'year': '', 'originator': '', 'pedigree': r.get('pedigree', ''), 'notes': ''})
    if k not in parents:                       # the bulletin's reading of a cross wins
        set_parents(k, [add(r.get('parent1', '')), add(r.get('parent2', ''))])
    for pcol in ('parent1', 'parent2'):
        if r.get(pcol):
            add(r[pcol])

print(f'  {len(names):,} distinct lines after folding spellings')


# ---------------------------------------------------------------- no line is its own ancestor
def ancestors(start, limit=200_000):
    seen, q, n = set(), deque(parents.get(start, [])), 0
    while q and n < limit:
        a = q.popleft(); n += 1
        if a in seen:
            continue
        seen.add(a)
        q.extend(parents.get(a, []))
    return seen


cycles = []
for k in list(parents):
    keep = []
    for p in parents[k]:
        if k in ancestors(p):
            cycles.append((names[k], names[p]))
            continue
        keep.append(p)
    if keep != parents[k]:
        parents[k] = keep
        origin[k] = (origin.get(k, '') + '; an impossible parent was dropped').lstrip('; ')
if cycles:
    print(f'  dropped {len(cycles)} edge(s) that made a line its own ancestor, e.g. '
          + ', '.join(f'{c} <- {p}' for c, p in cycles[:3]))

# ---------------------------------------------------------------- graph measures
children = defaultdict(list)
for k, ps in parents.items():
    for p in ps:
        children[p].append(k)

sys.setrecursionlimit(50_000)


def memo_depth():
    depth, state = {}, {}

    def go(k):
        if k in depth:
            return depth[k]
        if state.get(k) == 'open':
            return 0
        state[k] = 'open'
        ps = [p for p in parents.get(k, []) if p in names]
        depth[k] = 0 if not ps else 1 + max(go(p) for p in ps)
        state[k] = 'done'
        return depth[k]

    for k in list(names):
        go(k)
    return depth


depth = memo_depth()


def descendants(k):
    seen, q = set(), deque(children.get(k, []))
    while q:
        c = q.popleft()
        if c in seen:
            continue
        seen.add(c)
        q.extend(children.get(c, []))
    return seen


def founder_mix():
    """Each line's ancestry as shares of the lines with no recorded parent (the halving rule).

    A selection has one parent, so it inherits that parent's composition whole.
    """
    mix, state = {}, {}

    def go(k):
        if k in mix:
            return mix[k]
        if state.get(k) == 'open':
            return {k: 1.0}
        state[k] = 'open'
        ps = [p for p in parents.get(k, []) if p in names]
        if not ps:
            out = {k: 1.0}
        else:
            share = 1.0 / len(ps)
            acc = defaultdict(float)
            for p in ps:
                for f, v in go(p).items():
                    acc[f] += v * share
            out = {f: v for f, v in acc.items() if v >= 0.0005}
        state[k] = 'done'
        mix[k] = out
        return out

    for k in list(names):
        go(k)
    return mix


mix = founder_mix()
is_founder = {k for k in names if not [p for p in parents.get(k, []) if p in names]}
print(f'  {len(is_founder):,} lines have no recorded parent; deepest pedigree is {max(depth.values())} generations')

# ---------------------------------------------------------------- year and species
meta = {}
for k in names:
    m = meta_src.get(k, {})
    y = clean(m.get('year', ''))
    meta[k] = {
        'year': y if re.fullmatch(r'(19|20)\d\d', y) else '',
        'decade': f'{int(y) // 10 * 10}s' if re.fullmatch(r'(19|20)\d\d', y) else '',
        'originator': clean(m.get('originator', ''))[:70],
        'species': species_of.get(k, ''),
        'pedigree': clean(m.get('pedigree', '')),
        'notes': clean(m.get('notes', '')),
    }

# ---------------------------------------------------------------- write
OUT.mkdir(parents=True, exist_ok=True)
nkids = {k: len(descendants(k)) for k in names}
carry = defaultdict(list)
for k, m in mix.items():
    for f, v in m.items():
        carry[f].append(v)


def group_of(k):
    if k in is_founder:
        return 'No parents recorded'
    if k in released:
        return 'Released cultivar'
    return 'Breeding line'


with open(OUT / 'pedigree_lines.csv', 'w', newline='') as fh:
    w = csv.writer(fh)
    w.writerow(['line', 'parent1', 'parent2', 'parent_source', 'group', 'year', 'decade', 'species',
                'country', 'germplasm_type', 'record_source',
                'originator', 'generations', 'n_descendants', 'n_children', 'top_founder',
                'top_founder_share', 'pedigree_as_published', 'notes', 'other_parents_reported', 'spellings'])
    for k in sorted(names, key=lambda x: names[x].lower()):
        ps = [p for p in parents.get(k, []) if p in names]
        m = meta[k]
        top = max(mix.get(k, {}).items(), key=lambda kv: kv[1], default=(None, 0))
        w.writerow([
            names[k], names.get(ps[0], '') if ps else '', names.get(ps[1], '') if len(ps) > 1 else '',
            origin.get(k, 'none reported'), group_of(k), m['year'], m['decade'],
            m['species'] or species_of.get(k, ''), country_of.get(k, ''), type_of.get(k, ''),
            source_of.get(k, 'CottonGen germplasm'),
            m['originator'], depth.get(k, 0), nkids.get(k, 0), len(children.get(k, [])),
            names.get(top[0], '') if top[0] else '', f'{top[1]:.3f}' if top[0] else '',
            m['pedigree'], m['notes'], conflict.get(k, ''),
            ' | '.join(sorted(spellings[k])) if len(spellings[k]) > 1 else '',
        ])

with open(OUT / 'pedigree_edges.csv', 'w', newline='') as fh:
    w = csv.writer(fh)
    w.writerow(['line', 'parent', 'role', 'source'])
    for k in sorted(names, key=lambda x: names[x].lower()):
        for i, p in enumerate([p for p in parents.get(k, []) if p in names]):
            w.writerow([names[k], names[p], f'parent{i + 1}', source_of.get(k, '')])

with open(OUT / 'pedigree_founders.csv', 'w', newline='') as fh:
    w = csv.writer(fh)
    w.writerow(['founder', 'species', 'n_descendants', 'mean_contribution', 'summed_contribution', 'lines_carrying'])
    rows = [(names.get(f, f), meta.get(f, {}).get('species', ''), nkids.get(f, 0),
             sum(vs) / len(vs), sum(vs), len(vs)) for f, vs in carry.items()]
    for r in sorted(rows, key=lambda r: -r[4]):
        w.writerow([r[0], r[1], r[2], f'{r[3]:.4f}', f'{r[4]:.1f}', r[5]])

with open(OUT / 'pedigree_contrib.csv', 'w', newline='') as fh:
    w = csv.writer(fh)
    w.writerow(['line', 'founder', 'contribution'])
    for k in sorted(names, key=lambda x: names[x].lower()):
        for f, v in sorted(mix.get(k, {}).items(), key=lambda kv: -kv[1])[:8]:
            if v >= 0.01 and f != k:
                w.writerow([names[k], names.get(f, f), f'{v:.4f}'])

# ---------------------------------------------------------------- the base, decade by decade
top_f = [f for f, _ in sorted(carry.items(), key=lambda kv: -sum(kv[1]))[:10]]
river, river_n = defaultdict(lambda: defaultdict(float)), Counter()
for k, m in meta.items():
    dec = m.get('decade')
    if not dec:
        continue
    river_n[dec] += 1
    m2 = mix.get(k, {})
    for f in top_f:
        river[dec][f] += m2.get(f, 0.0)
    river[dec]['other'] += max(0.0, sum(m2.values()) - sum(m2.get(f, 0) for f in top_f))

with open(OUT / 'pedigree_decades.csv', 'w', newline='') as fh:
    w = csv.writer(fh)
    w.writerow(['decade', 'n_lines', 'founder', 'mean_share'])
    for dec in sorted(river):
        n = river_n[dec]
        for f in top_f + ['other']:
            v = river[dec].get(f, 0.0) / max(1, n)
            if v > 0:
                w.writerow([dec, n, names.get(f, f), f'{v:.4f}'])

# ---------------------------------------------------------------- compact graph for the browser
order = sorted(names, key=lambda k: names[k].lower())
idx = {k: i for i, k in enumerate(order)}
GROUPS = ['', 'Released cultivar', 'Breeding line', 'No parents recorded']
graph = {
    'names': [names[k] for k in order],
    'p1': [idx[parents[k][0]] if parents.get(k) and parents[k][0] in idx else -1 for k in order],
    'p2': [idx[parents[k][1]] if len(parents.get(k, [])) > 1 and parents[k][1] in idx else -1 for k in order],
    'gen': [depth.get(k, 0) for k in order],
    'desc': [nkids.get(k, 0) for k in order],
    'group': [GROUPS.index(group_of(k)) for k in order],
    'groups': GROUPS,
    'year': {str(idx[k]): meta[k]['year'] for k in order if meta[k]['year']},
    'species': {str(idx[k]): ('Pima' if 'barbadense' in meta[k]['species'] else 'Upland')
                for k in order if meta[k]['species']},
    'source': {str(idx[k]): origin[k] for k in order if origin.get(k) and origin[k] != 'both parents reported'},
    'conflict': {str(idx[k]): conflict[k] for k in order if k in conflict},
    'alias': {sp: idx[k] for k in order for sp in spellings[k] if sp != names[k]},
}
(OUT / 'pedigree_graph.json').write_text(json.dumps(graph, separators=(',', ':')))
print(f"  pedigree_graph.json {len(json.dumps(graph, separators=(',', ':'))) / 1024:.0f} KB ({len(order):,} lines)")

species = Counter(m['species'] for m in meta.values() if m['species'])
summary = {
    'n_lines': len(names),
    'n_edges': sum(len([p for p in ps if p in names]) for ps in parents.values()),
    'n_released': len(released),
    'n_breeding_lines': len(names) - len(released),
    'n_reported_both': sum(1 for k in names if origin.get(k) == 'both parents reported'),
    'n_selections': sum(1 for k in names if origin.get(k) == 'a selection from one parent'),
    'n_unresolved': len(is_founder),
    'max_generations': max(depth.values()),
    'mean_generations': round(sum(depth.values()) / len(depth), 2),
    'n_with_year': sum(1 for m in meta.values() if m['year']),
    'species': species.most_common(),
    'decades': sorted((d, n) for d, n in river_n.items()),
    'top_founders': [
        {'founder': names.get(f, f), 'species': meta.get(f, {}).get('species', ''),
         'summed': round(sum(vs), 1), 'lines': len(vs), 'mean': round(sum(vs) / len(vs), 4)}
        for f, vs in sorted(carry.items(), key=lambda kv: -sum(kv[1]))[:25]],
    'river_founders': [names.get(f, f) for f in top_f],
    'n_conflicting_rows': len(conflict),
    'n_cycles_dropped': len(cycles),
    'n_aliases': sum(len(v) - 1 for v in spellings.values() if len(v) > 1),
    'countries': dict(Counter(c for c in country_of.values() if c).most_common()),
    'n_from_cottongen': sum(1 for v in source_of.values() if v == 'CottonGen germplasm'),
    'source': ('Bowman, Gutierrez, Percy, Calhoun and May (2006), Pedigrees of Upland and Pima Cotton '
               'Cultivars Released Between 1970 and 2005, Bulletin 1155, Mississippi Agricultural and '
               'Forestry Experiment Station, together with the CottonGen germplasm records '
               '(cottongen.org), whose maternal and paternal parent fields and pedigree strings cover '
               'the accessions the bulletin does not, from breeding programmes worldwide'),
}
(OUT / 'pedigree_summary.json').write_text(json.dumps(summary, indent=1))
print(f"wrote pedigree_lines.csv ({len(names):,}), pedigree_edges.csv ({summary['n_edges']:,}), "
      f"pedigree_founders.csv, pedigree_contrib.csv, pedigree_decades.csv, pedigree_summary.json")
print(f"  {len(released):,} released cultivars · both parents {summary['n_reported_both']:,} · "
      f"selections {summary['n_selections']:,} · no parent {len(is_founder):,}")
