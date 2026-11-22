# Original data

Everything the site's data comes from. The files here are unchanged copies of what was downloaded, except
`authored/` (text written for the site) and `recorded/` (fixed settings, see below). The Python scripts in `data/` turn them into what
the site uses:

| Script (in `data/`) | Builds or checks | From |
|---|---|---|
| `build_story.py` | `story.json` (salaries, jobs, map, careers) and `story-data.js` (the same data as a script, which `index.html` loads) | `salaries/`, `mappings/`, `projections/2025-35/`, `bls-api/`, `oews-state/`, `census/`, `authored/`, `recorded/` |
| `build_work_feel.py` | `work-feel.js` (page 5) | `onet/` |
| `build_oews_industry.py` | `oews-industry.json`, `oews-industry.js` (page 8) | `oews/` |
| `build_bls_2016_26.py` | `BLS_2016_26` in `app.js` (page 12, past ten years) | `projections/2016-26/` |
| `build_text_facts.py` | the facts written in the page texts of `app.js` (pages 6, 13, 15) | `salaries/`, `projections/2025-35/`, `onet/`, `cps/` |

Check everything at once (writes nothing): `python data/build_all.py` from the project folder.
Python 3.10+ with pandas, numpy and openpyxl.

## Files

| Folder / file | What it is | Source |
|---|---|---|
| `salaries/salaries1.csv`, `salaries2.csv` | Salary records (job title, experience level, salary in USD, residence, remote ratio, …), two overlapping exports of the same dataset | aijobs.net salary data, https://aijobs.net/salaries/ (downloaded Sept 2026) |
| `mappings/job_title_to_career_category_mapping.csv` | Each of the 289 job titles → a career category | Made by the team for the earlier prototypes |
| `mappings/job_family_master_mapping.csv` | Each career category and BLS occupation code → one of the six careers | Made by the team for the earlier prototypes |
| `projections/2025-35/occupation.xlsx` | BLS Employment Projections 2025–35 (Tables 1.2 and 1.10 are used) | https://www.bls.gov/emp/data/occupational-data.htm |
| `projections/2016-26/occupation.xlsx` | BLS Employment Projections 2016–26, archived release (Table 1.2) | https://www.bls.gov/emp/data/projections-archive.htm |
| `bls-api/oews_state_employment_may2025.json` | Jobs per state, May 2025, for 15-1211, 15-1212, 15-1241, 15-1242, 15-1243, 15-1244 (the answers of the BLS Public Data API, series `OEUS{state FIPS}00000000000{code}01`) | https://api.bls.gov/publicAPI/v1/timeseries/data/ (fetched Nov 2026) |
| `oews-state/oesm24st.zip` | BLS OEWS May 2024 state estimates (`state_M2024_dl.xlsx`): the map for four careers | https://www.bls.gov/oes/special-requests/oesm24st.zip |
| `oews-state/oesm25st.zip` | BLS OEWS May 2025 state estimates (`state_M2025_dl.xlsx`): one number BLS suppressed in May 2024 | https://www.bls.gov/oes/special-requests/oesm25st.zip |
| `oews/oesm15in4.zip` … `oesm25in4.zip` | BLS OEWS national industry-specific estimates, May 2015–May 2025 (sheet `natsector_M{year}_dl.xlsx`) | https://www.bls.gov/oes/special-requests/oesm15in4.zip … `oesm25in4.zip` |
| `census/cb_2024_us_state_20m.zip` | U.S. Census Bureau cartographic boundary file, states, 2024, 1:20,000,000 (shapefile): state codes, names and outlines | https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_state_20m.zip |
| `onet/db_31_0_text.zip` | O*NET 31.0 database, text version (`Work Context.txt` is used) | https://www.onetcenter.org/dl_files/database/db_31_0_text.zip |
| `cps/cpsaat11b.xlsx` | BLS Current Population Survey 2025, table 11b: employed persons by detailed occupation and age (median age) | https://www.bls.gov/cps/cpsaat11b.xlsx |
| `authored/role_texts.json` | The text the site shows on page 3 for the 10 most common job titles of each career (description, 3 duties, 5 key skills) | Written for the site (see the file's `_about` note) |
| `recorded/site_settings.json` | The six careers, their colours, the experience levels and the notes on the data in `story.json` (see below) | Made by the team |

### authored/ and recorded/

`authored/role_texts.json` is written content, not values taken from a dataset: the file itself is the original. The
job titles it describes and their record counts are computed from the salary data.

`recorded/site_settings.json` holds fixed settings rather than data: the six careers in order, each career's colour
(the site itself draws with its own colours in `app.js`), the four experience levels, and the `meta` notes in
`story.json` on where its numbers come from. The file has an `_about` note.

## How the numbers are made

- **Salaries** (`build_story.py`): `salaries1.csv` + `salaries2.csv` combined, exact duplicate rows removed (34,024
  records), kept for U.S. residents in work year 2024 (23,580), mapped title → category → career (19,313 records in
  the six careers). Per career: quartiles and percentiles (linear interpolation), a $20k histogram, the 10 most
  common titles, and the median and share of each experience level.
- **Jobs and openings**: Table 1.2 of the 2025–35 projections, summed over each career's occupations; growth and
  openings per 1,000 jobs are computed from the sums; the wage is the job-weighted mean of the occupations' medians.
- **Jobs per state** (map on page 4), summed over each career's occupations, suppressed values left out:
  Data Engineering and Systems, Cloud & Security from the May 2025 BLS API answers; the other four careers from the
  May 2024 state file (with a job-weighted median wage and location quotient). Each occupation is counted in one
  career only, as in `mappings/job_family_master_mapping.csv`: 15-1212 information security analysts are in Systems,
  Cloud & Security (an earlier build also counted them under Software, which counted those jobs twice). Vermont's
  software developers (suppressed in May 2024) are filled in from May 2025.
- **State list and map**: the 50 states and DC, codes and names from the Census file. The outlines are the
  Census 2024 1:20m state boundaries with longitude/latitude rounded to 5 decimals, projected with the EPSG:5070
  equal-area Albers projection (NAD83 / Conus Albers), scaled to fit 10..710 × 10..380 and rounded to 0.1.
- `story.json` and `story-data.js` are written by `build_story.py --write`, so a rebuild matches them byte for byte.
  (A few location quotients, not shown on the site, can differ in the last digits on another computer: floating-point
  sums depend on the order of operations and the library version.)
- **Industry pay by year** (`build_oews_industry.py` → `oews-industry.json` and `oews-industry.js`, which sets
  `window.OEWS_IND` for page 8): the OEWS national industry-specific estimates, May 2015 – May 2025, by NAICS sector
  (20 sectors including 99 = government), shown as one continuous timeline.
  `data[year][naics][family] = {emp, mean, median, suppressed, topcoded, occ:[{code, title, emp, median, mean}]}`;
  `national[year][family] = {emp, mean, median}`. mean = employment-weighted mean wage; median = employment-weighted
  average of the occupations' medians (an approximation). SOC periods: 2015–18 = 2010 SOC, 2019–20 = hybrid,
  2021–25 = 2018 SOC (codes per period in `meta.familyCodes`). Data scientists, database architects and QA testers
  have no codes before 2019 and are only partly counted in 2019–20 (15-2098 = 53k in 2020 vs 15-2051 = 106k in 2021),
  so DS / Data Eng / Software widen up to 2021 (`meta.breaks`). OEWS is not designed for year-to-year comparison.
- **Facts in the page texts** (`build_text_facts.py`): growth rates (Table 1.2) and occupation switching rates
  (Table 1.10, job-weighted per career) of the 2025–35 projections, the number of salary records, the O*NET survey
  sizes and the CPS median age, each checked against the sentence in `app.js` that states it.
