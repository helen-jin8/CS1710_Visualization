#!/usr/bin/env python3
"""Build data/story.json and data/story-data.js (the site's main dataset) from the original data in data/original/.

story-data.js holds exactly the data of story.json as a script that sets window.__STORY__. index.html loads it, and
app.js uses window.__STORY__ when it is there; only without it does app.js fetch story.json. Browsers block that fetch
when index.html is opened straight from disk (file://), so story-data.js is what lets the site work without a server.

Steps
  1. Salaries (aijobs.net): salaries1.csv + salaries2.csv are combined and exact duplicate rows removed (as in the MS2
     notebook), then kept for U.S. residents in work year 2024. Each job title is mapped to a career category and each
     category to one of the six careers (mappings/*.csv). Per career: quartiles and percentiles, a $20k histogram, the
     10 most common job titles and the four experience levels.
  2. BLS Employment Projections 2025-35 (projections/2025-35/occupation.xlsx, Table 1.2): jobs in 2025 and 2035, growth,
     openings a year and median wage of each career's occupations (codes in mappings/job_family_master_mapping.csv).
  3. BLS OEWS state estimates, jobs per state for the map on page 4. Data Engineering and Systems, Cloud & Security:
     May 2025, from the BLS API answers in bls-api/oews_state_employment_may2025.json. The other four careers: May 2024,
     from oews-state/oesm24st.zip, plus one number BLS suppressed there taken from oews-state/oesm25st.zip.
  4. The state list (the 50 states and DC: Census state codes and names) and the map outlines (Census 2024 state
     boundaries, projected with the EPSG:5070 Albers projection): census/cb_2024_us_state_20m.zip.
  5. The role texts of page 3, written by the team (authored/role_texts.json), and the fixed settings (recorded/
     site_settings.json: the six careers, their colours, the experience levels and the notes on the data sources).

Run (from the project folder)
  python data/build_story.py           rebuild everything and compare it with data/story.json, and check that
                                       data/story-data.js holds exactly the data of story.json (writes nothing)
  python data/build_story.py --write   rebuild and write data/story.json and data/story-data.js
  python data/build_story.py --sync-js write data/story-data.js from the current data/story.json (story.json itself
                                       is not touched)
Needs Python 3.10+ with pandas, numpy and openpyxl.
"""
import argparse
import io
import json
import math
import struct
import sys
import zipfile
from decimal import Decimal
from pathlib import Path

import numpy as np
import openpyxl
import pandas as pd

HERE = Path(__file__).resolve().parent
ORIG = HERE / 'original'
STATE_2024 = ORIG / 'oews-state' / 'oesm24st.zip'   # BLS OEWS May 2024 state file
STATE_2025 = ORIG / 'oews-state' / 'oesm25st.zip'   # BLS OEWS May 2025 state file (one fill-in, see FILLS)


def recorded(name, folder='recorded'):
    d = json.load(open(ORIG / folder / name, encoding='utf-8'))
    d.pop('_about', None)
    return d


# ---------------------------------------------------------------- 1. salaries
def load_salaries(families):
    s1 = pd.read_csv(ORIG / 'salaries' / 'salaries1.csv')
    s2 = pd.read_csv(ORIG / 'salaries' / 'salaries2.csv')
    df = pd.concat([s1, s2], ignore_index=True).drop_duplicates().sort_values(by='work_year').reset_index(drop=True)
    titles = pd.read_csv(ORIG / 'mappings' / 'job_title_to_career_category_mapping.csv')
    master = pd.read_csv(ORIG / 'mappings' / 'job_family_master_mapping.csv')
    sal_map = master[master.source == 'salaries_grouped.csv']
    category_of = dict(zip(titles.original_job_title, titles.career_category))
    family_of = dict(zip(sal_map.key, sal_map.job_family))
    us = df[(df.work_year == 2024) & (df.employee_residence == 'US')].copy()
    us['category'] = us.job_title.map(category_of)
    us['family'] = us.category.map(family_of)
    for key, n in zip(sal_map.key, sal_map.n_or_employment):   # the master mapping records each category's size: check it
        got = int((us.category == key).sum())
        if got != n:
            sys.exit(f'salary category {key!r}: {got} records, the mapping says {n}')
    us = us[us.family.notna()]
    assert set(us.family) <= set(families)
    return us, master


def quantiles(v):
    q = lambda p: float(np.quantile(v, p))   # linear interpolation between order statistics
    return {'q1': q(.25), 'median': q(.5), 'q3': q(.75), 'p10': q(.1), 'p90': q(.9)}


def family_salary_data(rows, color, levels, role_texts):
    v = np.sort(rows.salary_in_usd.to_numpy(dtype=float))
    n = len(v)
    out = {'color': color, 'n': n, **quantiles(v)}
    out['hist'] = []
    for lo in range(20000, 800000, 20000):                    # $20k bins, [lo, hi)
        c = int(((v >= lo) & (v < lo + 20000)).sum())
        out['hist'].append({'lo': lo, 'hi': lo + 20000, 'count': c, 'pct': c / n * 100})
    counts = rows.job_title.value_counts()
    top = sorted(counts.items(), key=lambda t: (-t[1], t[0]))[:10]   # most records first, ties alphabetical
    out['roles'] = [{'title': t, 'records': int(c), **role_texts[t]} for t, c in top]
    out['experience'] = []
    for lv in levels:
        e = rows[rows.experience_level == lv['code']].salary_in_usd.to_numpy(dtype=float)
        out['experience'].append({'code': lv['code'], 'label': lv['label'], 'n': len(e), 'share': len(e) / n * 100,
                                  'median': float(np.quantile(e, .5))})
    return out


# ---------------------------------------------------------------- 2. BLS projections 2025-35
def projections(master, families):
    wb = openpyxl.load_workbook(ORIG / 'projections' / '2025-35' / 'occupation.xlsx', read_only=True, data_only=True)
    t12 = {str(r[1]).strip(): r for r in wb['Table 1.2'].iter_rows(min_row=3, values_only=True) if r and r[1]}
    bls_map = master[master.source != 'salaries_grouped.csv']
    out = {}
    for f in families:
        codes = list(bls_map[bls_map.job_family == f].key)
        occ = []
        for c in codes:
            r = t12[c]   # title, code, type, emp 2025, emp 2035, ..., change %, ..., openings, median wage (thousands of jobs)
            occ.append({'code': c, 'name': str(r[0]).strip(), 'employment': round(r[3] * 1000),
                        'employmentFuture': round(r[4] * 1000), 'growth': r[8], 'annualOpenings': round(r[10] * 1000),
                        'wage': r[11], 'family': f})
        e = sum(o['employment'] for o in occ)
        e35 = sum(o['employmentFuture'] for o in occ)
        op = sum(o['annualOpenings'] for o in occ)
        out[f] = {'employment': e, 'employment2035': e35, 'growth': (e35 - e) / e * 100, 'openings': op,
                  'openingsPer1000': op / e * 1000, 'wageIndicator': sum(o['employment'] * o['wage'] for o in occ) / e,
                  'occupations': occ, 'representativeCode': codes[0]}
    return out


# ---------------------------------------------------------------- 3. jobs per state (OEWS May 2025)
API_CODES = {'Data Engineering & Architecture': ['15-1242', '15-1243'],
             'Systems, Cloud & Security': ['15-1211', '15-1212', '15-1241', '15-1244']}


def geography_from_api(states):
    api = json.load(open(ORIG / 'bls-api' / 'oews_state_employment_may2025.json', encoding='utf-8'))
    out = {}
    for f, codes in API_CODES.items():
        rows = []
        for st in states:   # every state, in the state list's order; codes BLS suppressed in a state are left out
            vals = [api.get(st['abbr'], {}).get(c.replace('-', '')) for c in codes]
            have = [x for x in vals if x is not None]
            row = {'state': st['abbr'], 'name': st['name'], 'employment': sum(have) if have else None,
                   'wageIndicator': None, 'locationQuotient': None, 'codes': codes}
            missing = [c for c, x in zip(codes, vals) if x is None]
            if missing:
                row['suppressed'] = missing
            rows.append(row)
        out[f] = rows
    return out


# The other four careers come from the BLS OEWS May 2024 state file. Their occupations for the map are below, the same
# codes as in mappings/job_family_master_mapping.csv. 15-1212 information security analysts belong to Systems, Cloud &
# Security only (API_CODES above); the earlier build also counted them under Software, so the map counted those jobs
# twice. Per state: jobs summed over the occupations BLS published there, a job-weighted average of the occupations'
# median annual wages, and a job-weighted location quotient; states with no published value are left out.
STATE_CODES = {'Data Science & Analytics': ['15-2051', '15-2041', '15-2031'],
               'AI & Machine Learning': ['15-1221'],
               'Software Engineering': ['15-1251', '15-1252', '15-1253'],
               'Data & Technology Management': ['11-3021']}
# BLS suppressed this number in May 2024; the earlier build added the May 2025 number (the row carries a note)
FILLS = [('Software Engineering', 'VT', '15-1252')]


def read_state_file(path, year):
    with zipfile.ZipFile(path) as z:
        name = next(n for n in z.namelist() if n.lower().endswith(f'state_m{year}_dl.xlsx'))
        df = pd.read_excel(io.BytesIO(z.read(name)), dtype=str)
    df.columns = [c.upper() for c in df.columns]
    for c in ('TOT_EMP', 'A_MEDIAN', 'LOC_QUOTIENT'):
        df[c] = pd.to_numeric(df[c].str.replace(',', ''), errors='coerce')
    return df


def geography_from_state_files(states):
    may24, may25 = read_state_file(STATE_2024, 2024), read_state_file(STATE_2025, 2025)
    names = {s['abbr']: s['name'] for s in states}
    out = {}
    for f, codes in STATE_CODES.items():
        rows = []
        for abbr in sorted(names):
            d = may24[(may24.PRIM_STATE == abbr) & may24.OCC_CODE.isin(codes) & may24.TOT_EMP.notna()]
            if d.empty:
                continue
            w, q = d[d.A_MEDIAN.notna()], d[d.LOC_QUOTIENT.notna()]
            row = {'state': abbr, 'name': names[abbr], 'employment': int(d.TOT_EMP.sum()),
                   'wageIndicator': float((w.TOT_EMP * w.A_MEDIAN).sum() / w.TOT_EMP.sum()) if len(w) else None,
                   'locationQuotient': float((q.TOT_EMP * q.LOC_QUOTIENT).sum() / q.TOT_EMP.sum()) if len(q) else None}
            for ff, st, code in FILLS:
                if (ff, st) == (f, abbr):
                    r25 = may25[(may25.PRIM_STATE == abbr) & (may25.OCC_CODE == code)].iloc[0]
                    add = int(r25.TOT_EMP)
                    row['employment'] += add
                    row['note'] = (f'Original series omitted {code} {r25.OCC_TITLE.strip()} for {names[abbr]}; '
                                   f'added {add:,} from BLS OEWS May 2025 (API).')
            rows.append(row)
        out[f] = rows
    return out


# ---------------------------------------------------------------- 3b. the state list and the map outlines
CENSUS_ZIP = ORIG / 'census' / 'cb_2024_us_state_20m.zip'   # U.S. Census cartographic boundary file, 2024, 1:20,000,000


def read_census_states():
    """Read the Census shapefile (inside the zip) with a small reader: per state its codes, name and polygon rings."""
    z = zipfile.ZipFile(CENSUS_ZIP)
    shp = z.read(next(n for n in z.namelist() if n.endswith('.shp')))
    dbf = z.read(next(n for n in z.namelist() if n.endswith('.dbf')))
    nrec, hlen, rlen = struct.unpack('<IHH', dbf[4:12])
    fields, o = [], 32
    while dbf[o] != 0x0D:
        fields.append((dbf[o:o + 11].split(b'\0')[0].decode(), dbf[o + 16])); o += 32
    recs = []
    for i in range(nrec):
        row, d, at = dbf[hlen + i * rlen + 1:hlen + (i + 1) * rlen], {}, 0
        for name, flen in fields:
            d[name] = row[at:at + flen].decode('utf-8').strip(); at += flen
        recs.append(d)
    out, o = {}, 100
    for rec in recs:
        clen = struct.unpack('>i', shp[o + 4:o + 8])[0] * 2
        body = shp[o + 8:o + 8 + clen]; o += 8 + clen
        nparts, npts = struct.unpack('<ii', body[36:44])
        parts = list(struct.unpack(f'<{nparts}i', body[44:44 + 4 * nparts])) + [npts]
        xy = struct.unpack(f'<{2 * npts}d', body[44 + 4 * nparts:44 + 4 * nparts + 16 * npts])
        pts = list(zip(xy[0::2], xy[1::2]))
        out[rec['STATEFP']] = {'abbr': rec['STUSPS'], 'name': rec['NAME'], 'rings': [pts[a:b] for a, b in zip(parts, parts[1:])]}
    return out


def state_list(census):
    """The 50 states and DC in FIPS order (state FIPS codes 01-56; the Census file also holds Puerto Rico, 72)."""
    fips = sorted(f for f in census if f <= '56')
    if len(fips) != 51:
        sys.exit(f'expected the 50 states and DC in the Census file, found {len(fips)}')
    return [{'abbr': census[f]['abbr'], 'fips': f, 'name': census[f]['name']} for f in fips]


def state_paths(census, states):
    """SVG outlines of the lower 48 states and DC for the 720 x 390 map: longitude/latitude rounded to 5 decimals, the
    EPSG:5070 equal-area Albers projection (NAD83 / Conus Albers: GRS80, parallels 29.5 and 45.5, origin 23N 96W), then
    scaled to fit 10..710 x 10..380 and rounded to 0.1."""
    a, f = 6378137.0, 1 / 298.257222101
    e2 = f * (2 - f); e = math.sqrt(e2); rad = math.pi / 180
    q = lambda p: (1 - e2) * (math.sin(p) / (1 - e2 * math.sin(p) ** 2)
                              - math.log((1 - e * math.sin(p)) / (1 + e * math.sin(p))) / (2 * e))
    m = lambda p: math.cos(p) / math.sqrt(1 - e2 * math.sin(p) ** 2)
    p1, p2, p0, l0 = 29.5 * rad, 45.5 * rad, 23 * rad, -96 * rad
    n = (m(p1) ** 2 - m(p2) ** 2) / (q(p2) - q(p1)); C = m(p1) ** 2 + n * q(p1); rho0 = a * math.sqrt(C - n * q(p0)) / n

    def albers(lon, lat):
        rho = a * math.sqrt(C - n * q(lat * rad)) / n; th = n * (lon * rad - l0)
        return rho * math.sin(th), rho0 - rho * math.cos(th)

    shown = sorted((s for s in states if s['abbr'] not in ('AK', 'HI')), key=lambda s: s['abbr'])
    proj = {s['abbr']: [[albers(round(lo, 5), round(la, 5)) for lo, la in r] for r in census[s['fips']]['rings']] for s in shown}
    xs = [x for rings in proj.values() for r in rings for x, _ in r]; ys = [y for rings in proj.values() for r in rings for _, y in r]
    k = min(700 / (max(xs) - min(xs)), 370 / (max(ys) - min(ys)))
    X = 10 + (700 - k * (max(xs) + min(xs))) / 2; Y = 10 + (370 + k * (max(ys) + min(ys))) / 2
    return {'width': 720, 'height': 390,
            'paths': {ab: ' '.join('M' + ' L'.join(f'{k * x + X:.1f},{Y - k * y:.1f}' for x, y in r) + ' Z' for r in rings)
                      for ab, rings in proj.items()}}


# ---------------------------------------------------------------- the whole dataset
def build(skip_state_file=False):
    st = recorded('site_settings.json')
    families, levels = st['families'], st['levels']
    roles = recorded('role_texts.json', 'authored')
    census = read_census_states()
    states = state_list(census)
    us, master = load_salaries(families)
    fd = {f: family_salary_data(us[us.family == f], st['colors'][f], levels, roles[f]) for f in families}
    bls = projections(master, families)
    geo = geography_from_api(states)
    if not skip_state_file:
        geo.update(geography_from_state_files(states))
    return {'meta': dict(st['meta']), 'families': families, 'familyData': fd, 'blsFamily': bls,
            'geography': {f: geo[f] for f in families if f in geo},
            'states': states, 'statePaths': state_paths(census, states), 'levels': levels}


# ---------------------------------------------------------------- JSON written exactly like JavaScript's JSON.stringify
def js_number(x):
    if isinstance(x, (bool, np.bool_)):
        return 'true' if x else 'false'
    if isinstance(x, (int, np.integer)):
        return str(int(x))
    x = float(x)
    if not math.isfinite(x):
        return 'null'
    if x == 0:
        return '0'
    sign, digits, exp = Decimal(repr(x)).normalize().as_tuple()
    s, k = ''.join(map(str, digits)), len(digits)
    n = exp + k                                   # value = 0.s * 10**n
    if k <= n <= 21:
        r = s + '0' * (n - k)
    elif 0 < n <= 21:
        r = s[:n] + '.' + s[n:]
    elif -6 < n <= 0:
        r = '0.' + '0' * -n + s
    else:
        e = n - 1
        r = s[0] + ('.' + s[1:] if k > 1 else '') + 'e' + ('+' if e >= 0 else '-') + str(abs(e))
    return ('-' if sign else '') + r


def js_stringify(v, indent=None, level=0):
    if v is None:
        return 'null'
    if isinstance(v, str):
        return json.dumps(v, ensure_ascii=False)
    if isinstance(v, (bool, np.bool_, int, float, np.integer, np.floating)):
        return js_number(v)
    pad, inner = ('\n' + ' ' * (indent * level), '\n' + ' ' * (indent * (level + 1))) if indent else ('', '')
    if isinstance(v, dict):
        if not v:
            return '{}'
        sep = ': ' if indent else ':'
        items = [json.dumps(k, ensure_ascii=False) + sep + js_stringify(x, indent, level + 1) for k, x in v.items()]
        return '{' + inner + (',' + inner).join(items) + pad + '}'
    if isinstance(v, (list, tuple)):
        if not v:
            return '[]'
        return '[' + inner + (',' + inner).join(js_stringify(x, indent, level + 1) for x in v) + pad + ']'
    raise TypeError(type(v))


# ---------------------------------------------------------------- compare with the files the site uses
def compare(a, b, path='', out=None, tol=1e-12):
    """a = rebuilt, b = current file. Returns [(path, kind, rebuilt, current)]; kind 'digits' = equal except in the last
    digits of a decimal number (relative difference <= tol), 'diff' = a real difference."""
    out = [] if out is None else out
    if isinstance(a, dict) and isinstance(b, dict):
        for k in list(dict.fromkeys(list(a) + list(b))):
            if k not in a or k not in b:
                out.append((f'{path}.{k}', 'diff', a.get(k, '(missing)'), b.get(k, '(missing)')))
            else:
                compare(a[k], b[k], f'{path}.{k}', out, tol)
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            out.append((path, 'diff', f'{len(a)} items', f'{len(b)} items'))
        for i, (x, y) in enumerate(zip(a, b)):
            compare(x, y, f'{path}[{i}]', out, tol)
    elif isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool):
        if a != b:
            kind = 'digits' if abs(a - b) <= tol * max(abs(a), abs(b)) else 'diff'
            out.append((path, kind, a, b))
    elif a != b:
        out.append((path, 'diff', a, b))
    return out


def story_data_js(data):
    """The text of data/story-data.js: the same data as story.json, as a script that sets window.__STORY__."""
    return 'window.__STORY__ = ' + js_stringify(data) + ';\n'


def check_story_data_js(story_json_text):
    """Print whether data/story-data.js sets window.__STORY__ to exactly the data of story.json; return True if so."""
    path = HERE / 'story-data.js'
    if not path.exists():
        print('story-data.js: MISSING (python data/build_story.py --sync-js makes it from story.json)')
        return False
    have = path.read_text(encoding='utf-8')
    if have == story_data_js(json.loads(story_json_text)):
        print('story-data.js: sets window.__STORY__ to exactly the data of story.json')
        return True
    name = have.split('=', 1)[0].strip()
    if name != 'window.__STORY__':
        print(f'story-data.js: WRONG NAME, it sets {name[:40]} but app.js reads window.__STORY__ '
              '(python data/build_story.py --sync-js fixes it)')
    else:
        print('story-data.js: DIFFERENT from story.json (python data/build_story.py --sync-js makes it from story.json)')
    return False


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--write', action='store_true', help='write data/story.json and data/story-data.js')
    ap.add_argument('--sync-js', action='store_true', help='write data/story-data.js from the current data/story.json')
    args = ap.parse_args()
    if args.sync_js:
        text = story_data_js(json.loads((HERE / 'story.json').read_text(encoding='utf-8')))
        (HERE / 'story-data.js').write_text(text, encoding='utf-8', newline='')
        print('wrote data/story-data.js from data/story.json')
        return
    missing = [p for p in (STATE_2024, STATE_2025) if not p.exists()]
    skip = bool(missing)
    if skip and args.write:
        sys.exit('Missing ' + ', '.join(str(p.relative_to(HERE.parent)) for p in missing) + '; cannot write the dataset.')
    data = build(skip_state_file=skip)
    pretty = js_stringify(data, 2)
    if args.write:
        (HERE / 'story.json').write_text(pretty, encoding='utf-8', newline='')
        (HERE / 'story-data.js').write_text(story_data_js(data), encoding='utf-8', newline='')
        print('wrote data/story.json and data/story-data.js')
        return
    cur_text = (HERE / 'story.json').read_text(encoding='utf-8')
    cur = json.loads(cur_text)
    js_ok = check_story_data_js(cur_text)
    if skip:   # without the state file, the four careers' map numbers cannot be rebuilt: leave them out of the check
        print('NOTE: ' + ', '.join(str(p.relative_to(HERE.parent)) for p in missing) + ' is missing, so the map numbers of four careers are not checked.')
        cur['geography'] = {f: g for f, g in cur['geography'].items() if f in data['geography']}
    elif pretty == cur_text:
        print('story.json: rebuilt byte for byte')
        sys.exit(0 if js_ok else 1)
    diffs = compare(json.loads(js_stringify(data)), cur)
    real = [d for d in diffs if d[1] == 'diff']
    digits = [d for d in diffs if d[1] == 'digits']
    total = sum(1 for _ in _leaves(cur))
    print(f'story.json: {total} values compared; {total - len(diffs)} identical, {len(digits)} equal except in the '
          f'last digits (relative difference under 1e-12), {len(real)} different')
    if digits:
        parts = sorted({p.split('[')[0].split('.')[-1] if '.' in p else p for p, *_ in digits})
        print('  last-digit differences are in:', ', '.join(sorted({p.rsplit('.', 1)[-1].split('[')[0] for p, *_ in digits})))
    for p, _, a, b in real[:20]:
        print(f'  DIFFERENT {p}: rebuilt {a!r} | current {b!r}')
    sys.exit(1 if real or not js_ok else 0)


def _leaves(v):
    if isinstance(v, dict):
        for x in v.values():
            yield from _leaves(x)
    elif isinstance(v, list):
        for x in v:
            yield from _leaves(x)
    else:
        yield v


if __name__ == '__main__':
    main()
