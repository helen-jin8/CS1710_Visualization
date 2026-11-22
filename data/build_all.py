#!/usr/bin/env python3
"""Rebuild every processed data file of the site from data/original/ and check it against the files the site uses.
Writes nothing in data/ (rebuilt copies go to a temporary folder).

  1. build_story.py          data/story.json, data/story-data.js     salaries, BLS projections, BLS state jobs, Census map
  2. build_work_feel.py      data/work-feel.js                       O*NET 31.0 Work Context (original/onet/db_31_0_text.zip)
  3. build_oews_industry.py  data/oews-industry.json, .js            BLS OEWS industry files (original/oews/oesm15in4.zip ...)
  4. build_bls_2016_26.py    BLS_2016_26 in app.js (page 12)         BLS projections 2016-26 (original/projections/2016-26)
  5. build_text_facts.py     facts written in app.js's page texts    salaries, BLS projections, O*NET, CPS 2025 (original/cps)

Run (from the project folder):  python data/build_all.py
To write the files instead of checking them, run the steps one by one (see data/original/README.md).
"""
import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ORIG = HERE / 'original'
PY = sys.executable
results = []
sys.stdout.reconfigure(encoding='utf-8')   # print in UTF-8 even when the output goes to a file (Windows would use cp1252)


def step(name, ok, note=''):
    results.append((name, ok))
    print(f"[{ {True: ' OK ', False: 'FAIL', None: 'WAIT'}[ok] }] {name}" + (f'  {note}' if note else ''))


def run(args):
    p = subprocess.run([PY, *map(str, args)], cwd=HERE.parent, capture_output=True, text=True, encoding='utf-8',
                       env={**os.environ, 'PYTHONIOENCODING': 'utf-8'})   # each step writes UTF-8, as read here
    return p.returncode, (p.stdout + p.stderr).strip()


with tempfile.TemporaryDirectory() as tmp:
    tmp = Path(tmp)

    # 1. story.json, and story-data.js (the same data, loaded by index.html)
    code, out = run([HERE / 'build_story.py'])
    waiting = 'is missing' in out
    step('story.json, story-data.js', None if (waiting and code == 0) else code == 0,
         '\n      ' + out.replace('\n', '\n      '))

    # 2. work-feel.js: the script reads the Work Context table from the official O*NET zip, unpacked here
    with zipfile.ZipFile(ORIG / 'onet' / 'db_31_0_text.zip') as z:
        z.extract('db_31_0_text/Work Context.txt', tmp)
    code, out = run([HERE / 'build_work_feel.py', tmp / 'db_31_0_text' / 'Work Context.txt', HERE / 'story.json',
                     tmp / 'work-feel.js'])
    same = code == 0 and (tmp / 'work-feel.js').read_bytes() == (HERE / 'work-feel.js').read_bytes()
    step('work-feel.js', same, 'rebuilt byte for byte' if same else out[-500:])

    # 3. oews-industry.json / .js: run build_oews_industry.py's own code with its output sent to the temporary folder
    need = [ORIG / 'oews' / f'oesm{str(y)[2:]}in4.zip' for y in range(2015, 2026)]
    missing = [p.name for p in need if not p.exists()]
    if missing:
        step('oews-industry.json, oews-industry.js', None, 'missing in data/original/oews/: ' + ', '.join(missing))
    else:
        src = (HERE / 'build_oews_industry.py').read_text(encoding='utf-8').replace("(HERE / 'oews-industry.", "(OUT / 'oews-industry.")
        g = {'__file__': str(HERE / 'build_oews_industry.py'), '__name__': '__main__', 'OUT': tmp}
        with contextlib.redirect_stdout(io.StringIO()):   # its own messages would name data/ although it writes to tmp
            exec(compile(src, 'build_oews_industry.py', 'exec'), g)
        a = json.loads((tmp / 'oews-industry.json').read_text(encoding='utf-8'))
        b = json.loads((HERE / 'oews-industry.json').read_text(encoding='utf-8'))
        a['meta'].pop('built', None); b['meta'].pop('built', None)   # the build date is the only part allowed to differ
        js_a = (tmp / 'oews-industry.js').read_text(encoding='utf-8'); js_b = (HERE / 'oews-industry.js').read_text(encoding='utf-8')
        jsa = json.loads(js_a[js_a.index('=') + 1:].strip().rstrip(';')); jsb = json.loads(js_b[js_b.index('=') + 1:].strip().rstrip(';'))
        jsa['meta'].pop('built', None); jsb['meta'].pop('built', None)
        step('oews-industry.json, oews-industry.js', a == b and jsa == jsb, 'same data (only the build date differs)' if a == b and jsa == jsb else 'DIFFERENT')

    # 4. page 12's BLS 2016-26 numbers in app.js
    code, out = run([HERE / 'build_bls_2016_26.py'])
    step('BLS_2016_26 in app.js (page 12)', code == 0, out.splitlines()[-1] if out else '')

    # 5. facts written in the page texts (pages 6, 13 and 15)
    code, out = run([HERE / 'build_text_facts.py'])
    step('facts in the page texts of app.js', None if 'MISSING' in out else code == 0,
         out.splitlines()[-1] + ('  (waiting for data/original/cps/cpsaat11b.xlsx)' if 'MISSING' in out else '') if out else '')

print()
waiting = [n for n, ok in results if ok is None]
failed = [n for n, ok in results if ok is False]
if failed:
    print('Some files could not be rebuilt:', ', '.join(failed)); sys.exit(1)
if waiting:
    print('Everything that could be checked matches. Waiting for original files (see data/original/README.md):', ', '.join(waiting))
else:
    print('Every processed data file was rebuilt from data/original/ and matches the files the site uses.')
