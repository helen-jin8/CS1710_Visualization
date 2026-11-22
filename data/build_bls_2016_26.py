#!/usr/bin/env python3
"""Page 12 ("Which door stays open in 2035?"), left column: jobs in 2016 and job openings a year 2016-26.

Source: BLS Employment Projections 2016-26 (archived release), Table 1.2, in
data/original/projections/2016-26/occupation.xlsx (numbers in thousands). That release used the 2010 SOC, where data
scientists, database architects and software QA testers were not yet separate occupations, so each career is made of the
2010 occupations below (the same choice as in app.js). The site keeps these numbers in app.js as BLS_2016_26.

Run (from the project folder)
  python data/build_bls_2016_26.py    print the table as it appears in app.js and check it against app.js
Needs Python 3.10+ with openpyxl.
"""
import re
import sys
from pathlib import Path

import openpyxl

HERE = Path(__file__).resolve().parent
CODES = {   # 2010 SOC occupations of each career
    'Data Science & Analytics': ['15-2031', '15-2041', '15-2099'],
    'AI & Machine Learning': ['15-1111'],
    'Data Engineering & Architecture': ['15-1141'],
    'Software Engineering': ['15-1131', '15-1132', '15-1133'],
    'Systems, Cloud & Security': ['15-1121', '15-1122', '15-1143', '15-1142'],
    'Data & Technology Management': ['11-3021'],
}


def table():
    ws = openpyxl.load_workbook(HERE / 'original' / 'projections' / '2016-26' / 'occupation.xlsx',
                                read_only=True, data_only=True)['Table 1.2']
    rows = {str(r[1]).strip(): r for r in ws.iter_rows(min_row=3, values_only=True) if r and r[1]}
    # columns: title, code, type, employment 2016, employment 2026, distribution 2016, 2026, change number, change
    # percent, occupational openings 2016-26 annual average
    return {f: [[c, str(rows[c][0]).strip(), float(rows[c][3]), float(rows[c][9])] for c in codes]
            for f, codes in CODES.items()}


def as_js(t):
    num = lambda v: f'{v:.1f}'
    lines = [f" '{f}':[" + ','.join(f"['{c}','{name}',{num(e)},{num(o)}]" for c, name, e, o in rows) + ']'
             for f, rows in t.items()]
    return 'const BLS_2016_26={\n' + ',\n'.join(lines) + '\n};'


def main():
    t = table()
    js = as_js(t)
    print(js)
    app = (HERE.parent / 'app.js').read_text(encoding='utf-8')
    m = re.search(r'const BLS_2016_26=\{.*?\n\};', app, re.S)
    if not m:
        sys.exit('BLS_2016_26 not found in app.js')
    if m.group(0) == js:
        print('\napp.js BLS_2016_26: identical')
    else:
        print('\napp.js BLS_2016_26: DIFFERENT\n' + m.group(0))
        sys.exit(1)


if __name__ == '__main__':
    main()
