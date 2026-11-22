#!/usr/bin/env python3
"""Facts written into the page texts of app.js, computed from the original data and checked against app.js.

  page 6  (story)       "about 19,000 real 2024 U.S. salaries": the salary records of the six careers
  page 13 (Why? cards)  job growth 2025-35 (BLS projections, Table 1.2), how often people switch occupations (Table 1.10)
                        and the median age of software developers (BLS Current Population Survey 2025, table 11b)
  page 15 (notes)       "17-34 workers or job experts per occupation": the O*NET Work Context survey sizes

Run (from the project folder)
  python data/build_text_facts.py     compute every fact and check that app.js says exactly that
Needs Python 3.10+ with pandas, numpy and openpyxl (and build_story.py next to this file).
"""
import csv
import io
import json
import sys
import zipfile
from pathlib import Path

import openpyxl

HERE = Path(__file__).resolve().parent
ORIG = HERE / 'original'
sys.path.insert(0, str(HERE))
import build_story  # noqa: E402  (salaries and BLS projections, read the same way as for story.json)

CPS = ORIG / 'cps' / 'cpsaat11b.xlsx'
MINUS = '−'   # the minus sign used in the texts


def pct(v):   # a growth rate as the texts round it
    return round(v)


def main():
    app = (HERE.parent / 'app.js').read_text(encoding='utf-8')
    settings = build_story.recorded('site_settings.json')
    families = settings['families']
    us, master = build_story.load_salaries(families)
    bls = build_story.projections(master, families)
    wb = openpyxl.load_workbook(ORIG / 'projections' / '2025-35' / 'occupation.xlsx', read_only=True, data_only=True)
    t12 = {str(r[1]).strip(): r for r in wb['Table 1.2'].iter_rows(min_row=3, values_only=True) if r and r[1]}
    t110 = {str(r[1]).strip(): r for r in wb['Table 1.10'].iter_rows(min_row=3, values_only=True) if r and r[1]}
    growth = lambda code: t12[code][8]          # employment change, percent, 2025-35
    transfer = lambda code: t110[code][8]       # occupational transfer rate, 2025-35 annual average
    codes = [o['code'] for f in families for o in bls[f]['occupations']]
    checks = []   # (what, text that app.js must contain, extra condition or None)

    n = len(us)
    checks.append((f'salary records in the six careers: {n:,}', f'about {round(n, -3):,} real 2024 U.S. salaries', None))

    g = {c: growth(c) for c in ('15-2051', '11-3021', '15-1221', '15-1212', '15-1244', '15-1252', '15-1251', '15-1242', '15-1243')}
    checks += [
        (f'data scientists grow {g["15-2051"]}%', f'data scientist jobs grow {pct(g["15-2051"])}% by 2035', None),
        (f'computer and information systems managers grow {g["11-3021"]}%', f'run it (+{pct(g["11-3021"])}%)', None),
        (f'research scientists grow {g["15-1221"]}%', f'these jobs grow {pct(g["15-1221"])}% by 2035', None),
        (f'information security analysts grow {g["15-1212"]}%', f'security analyst jobs grow {pct(g["15-1212"])}%', None),
        (f'network and computer systems administrators change {g["15-1244"]}%', f'admin jobs ({MINUS}{abs(pct(g["15-1244"]))}%)', g['15-1244'] < 0),
        (f'Systems, Cloud & Security grows {bls["Systems, Cloud & Security"]["growth"]:.2f}%',
         f'the career grows only {pct(bls["Systems, Cloud & Security"]["growth"])}% overall', None),
        (f'software developers grow {g["15-1252"]}%', f'Developer jobs grow {pct(g["15-1252"])}%', None),
        (f'computer programmers change {g["15-1251"]}%', f'programmer jobs shrink {abs(pct(g["15-1251"]))}%', g['15-1251'] < 0),
        (f'database administrators change {g["15-1242"]}%', f'their jobs stop growing ({abs(pct(g["15-1242"]))}%)', abs(g['15-1242']) < 0.5),
        (f'database architects grow {g["15-1243"]}%', f'only architects grow (+{pct(g["15-1243"])}%)', None),
    ]
    # how often people switch to another occupation, per career (job-weighted over its occupations)
    switch = {f: sum(o['employment'] * transfer(o['code']) for o in bls[f]['occupations']) / bls[f]['employment'] for f in families}
    top, low = max(switch, key=switch.get), min(switch, key=switch.get)
    mgmt, de = 'Data & Technology Management', 'Data Engineering & Architecture'
    checks.append((f'IT managers switch occupations {transfer("11-3021")}% a year; highest of the six careers: {top}',
                   f'more than anyone here ({transfer("11-3021")}% a year)', top == mgmt))
    checks.append((f'Data Engineering switches {switch[de]:.2f}% a year; lowest of the six careers: {low}',
                   'People also rarely switch out of this career.', low == de))

    # O*NET Work Context survey sizes (N) of the careers' occupations, as used for page 5
    with zipfile.ZipFile(ORIG / 'onet' / 'db_31_0_text.zip') as z:
        rows = csv.DictReader(io.StringIO(z.read('db_31_0_text/Work Context.txt').decode('utf-8')), delimiter='\t')
        ns = {r['O*NET-SOC Code'][:7]: int(r['N']) for r in rows if r['O*NET-SOC Code'].endswith('.00') and r['O*NET-SOC Code'][:7] in codes
              and r['Element Name'] == 'Duration of Typical Work Week'}
    checks.append((f'O*NET survey sizes {min(ns.values())}-{max(ns.values())} over {len(ns)} occupations',
                   f'({min(ns.values())}–{max(ns.values())} workers or job experts per occupation)', None))

    # median age of software developers, BLS Current Population Survey 2025, table 11b
    if CPS.exists():
        ws = openpyxl.load_workbook(CPS, read_only=True, data_only=True).worksheets[0]
        ages = {}
        for r in ws.iter_rows(values_only=True):
            if r and isinstance(r[0], str) and isinstance(r[-1], (int, float)):
                ages[r[0].strip().lower()] = r[-1]
        names = {o['name'].lower(): o['code'] for f in families for o in bls[f]['occupations']}
        found = {nm: ages[nm] for nm in names if nm in ages}
        dev = ages.get('software developers')
        checks.append((f'median age of software developers {dev}, youngest of {len(found)} of the careers\' occupations in the table',
                       f'(median age {round(dev) if dev else "?"})', dev is not None and dev == min(found.values())))
    else:
        checks.append(('median age of software developers', 'MISSING: data/original/cps/cpsaat11b.xlsx', False))

    bad = 0
    for what, text, ok in checks:
        good = text in app and ok is not False
        bad += not good
        print(f"[{' OK ' if good else 'FAIL'}] {what}\n       app.js: {text}")
    print(f'\n{len(checks) - bad} of {len(checks)} facts in app.js match the original data')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')   # the texts use '−'; Windows would otherwise print to a file or pipe in cp1252
    main()
