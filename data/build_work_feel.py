"""Build data/work-feel.js (window.WORK_FEEL) for page 5, "What kind of workday to land on?".

Input: the O*NET database "Work Context.txt" (tab-separated) and data/story.json.
  O*NET 31.0 text database: https://www.onetcenter.org/dl_files/database/db_31_0_text.zip
  (file "db_31_0_text/Work Context.txt").
Run:   python data/build_work_feel.py "<path>/Work Context.txt" data/story.json data/work-feel.js

For each of the six careers, every question's answer shares are averaged over the career's BLS occupations
(story.json blsFamily[career].occupations), weighted by 2025 employment, then rounded to 100 people with the
largest-remainder method so each question adds up to exactly 100.
"""
import csv, collections, json, sys

QUESTIONS = {   # key: (O*NET element name, scale id)
    'hours':    ('Duration of Typical Work Week', 'CTP'),
    'contact':  ('Contact With Others', 'CXP'),
    'pressure': ('Time Pressure', 'CXP'),
    'facetime': ('Face-to-Face Discussions with Individuals and Within Teams', 'CXP'),
}

def people(shares):
    raw = [v * 100 / (sum(shares) or 1) for v in shares]
    base = [int(x) for x in raw]
    for i in sorted(range(len(raw)), key=lambda i: -(raw[i] - base[i]))[:100 - sum(base)]:
        base[i] += 1
    return base

def main(wc_path, story_path, out_path):
    story = json.load(open(story_path, encoding='utf-8'))
    occ = {f: [(o['code'], o['employment']) for o in v['occupations']] for f, v in story['blsFamily'].items()}
    cats = collections.defaultdict(dict)   # (soc, question) -> {category: share}
    labels = collections.defaultdict(dict)
    survey = {}
    for r in csv.DictReader(open(wc_path, encoding='utf-8'), delimiter='\t'):
        code = r['O*NET-SOC Code']
        if not code.endswith('.00'):
            continue
        for key, (el, scale) in QUESTIONS.items():
            if r['Element Name'] == el and r['Scale ID'] == scale:
                cats[(code[:7], key)][int(r['Category'])] = float(r['Data Value'])
                survey[code[:7]] = {'n': int(r['N']), 'date': r['Date'], 'source': r['Domain Source']}
    families = {}
    for f, codes in occ.items():
        families[f] = {}
        for key in QUESTIONS:
            have = [(c, w) for c, w in codes if (c, key) in cats]
            missing = [c for c, _ in codes if (c, key) not in cats]
            if missing:
                raise SystemExit(f'{f}: no O*NET {key} data for {missing}')
            total = sum(w for _, w in have)
            dist = collections.defaultdict(float)
            for c, w in have:
                for k, v in cats[(c, key)].items():
                    dist[k] += v * w / total
            families[f][key] = people([dist[k] for k in sorted(dist)])
    out = {
        'source': 'O*NET 31.0 Database, Work Context (U.S. Department of Labor, National Center for O*NET Development)',
        'url': 'https://www.onetcenter.org/database.html',
        'weights': 'BLS 2025 employment of each career\'s occupations (story.json blsFamily)',
        'categories': {   # low -> high, as in O*NET
            'hours': ['Less than 40 hours', '40 hours', 'More than 40 hours'],
            'contact': ['No contact', 'Occasional', 'About half the time', 'Most of the time', 'Constant'],
            'pressure': ['Never', 'Once a year or more', 'Once a month or more', 'Once a week or more', 'Every day'],
            'facetime': ['Never', 'Once a year or more', 'Once a month or more', 'Once a week or more', 'Every day'],
        },
        'survey': {c: survey[c] for f in occ for c, _ in occ[f]},
        'families': families,
    }
    with open(out_path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write('// Built by data/build_work_feel.py from O*NET 31.0 Work Context; people out of 100 per answer (low -> high).\n')
        fh.write('window.WORK_FEEL=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
    for f, v in families.items():
        print(f'{f[:30]:30}', {k: x for k, x in v.items()})

if __name__ == '__main__':
    main(*sys.argv[1:4])
