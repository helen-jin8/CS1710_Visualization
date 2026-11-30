# Data fields

What every field in the project's data means. Where each file comes from is in `original/README.md`, and how the
numbers are computed is in its section "How the numbers are made".

"The six careers" are, in this order: Data Science & Analytics, AI & Machine Learning, Data Engineering &
Architecture, Software Engineering, Systems, Cloud & Security, Data & Technology Management. Occupations are
identified by their SOC code (Standard Occupational Classification, e.g. `15-2051` = data scientists).

## 1. Original data (`data/original/`)

### `salaries/salaries1.csv`, `salaries/salaries2.csv` (aijobs.net)

One row per salary report. The two files are overlapping exports of the same dataset.

| Field | Meaning |
|---|---|
| `work_year` | Year the salary was paid (2020–2025). The site uses 2024. |
| `experience_level` | `EN` Entry, `MI` Mid, `SE` Senior, `EX` Executive |
| `employment_type` | `FT` full-time, `PT` part-time, `CT` contract, `FL` freelance |
| `job_title` | Job title as reported (mapped to a career by the two files in `mappings/`) |
| `salary` | Gross annual salary in `salary_currency` |
| `salary_currency` | Currency of `salary` (ISO 4217 code, e.g. `USD`, `GBP`) |
| `salary_in_usd` | `salary` in U.S. dollars. This is the salary the site uses. |
| `employee_residence` | Employee's country of residence (ISO 3166 two-letter code). The site keeps `US`. |
| `remote_ratio` | Share of the work done remotely, in percent: `0`, `50` or `100` |
| `company_location` | Country of the employer (ISO 3166 two-letter code) |
| `company_size` | `S` small, `M` medium, `L` large (as defined by aijobs.net) |

### `mappings/job_title_to_career_category_mapping.csv`

One row per job title (289 titles).

| Field | Meaning |
|---|---|
| `original_job_title` | The title exactly as written in the salary files |
| `career_category` | One of 17 intermediate categories (e.g. Data Science, Analytics & Business Intelligence). Titles in `Other` are not used on the site. |
| `display_job_title` | Display name of the category (the same as `career_category`) |
| `categorization_method` | `explicit` (title assigned by name), `domain_keyword` (assigned by keywords in the title) or `unclassified` |
| `records_all_years` | Number of salary records with this title, all years (both files combined, duplicate rows removed) |
| `records_us_2024` | Number of salary records with this title, U.S. residents, work year 2024 (duplicate rows removed) |

### `mappings/job_family_master_mapping.csv`

Links each salary category and each BLS occupation to one of the six careers (30 rows).

| Field | Meaning |
|---|---|
| `job_family` | One of the six careers |
| `job_family_id` | 1–6, the career's position in the order above |
| `source` | `salaries_grouped.csv`: the row maps a salary category; `bls_career_outlook_combined.csv`: the row maps a BLS occupation |
| `key` | The salary `career_category`, or the BLS SOC code |
| `label` | Name of the category or occupation |
| `n_or_employment` | Salary records (U.S., 2024) for a category; BLS employment in 2025 for an occupation |
| `note` | What `n_or_employment` counts: `records_us_2024` or `employment_2025` (four occupation rows read `employment_2025 (NEW)`, with the same meaning) |

### `bls-api/oews_state_employment_may2025.json`

`{state abbreviation: {SOC code without the dash, e.g. 151211: jobs in May 2025}}`, for the six occupations
15-1211, 15-1212, 15-1241, 15-1242, 15-1243 and 15-1244. `null` = value suppressed by BLS.

### `authored/role_texts.json`

`{career: {job title: {description, responsibilities, skills}}}`: the text shown on page 3 for the 10 most common
titles of each career. `description` is one sentence, `responsibilities` 3 duties, `skills` 5 key skills. `_about`
describes the file.

### `recorded/site_settings.json`

| Field | Meaning |
|---|---|
| `families` | The six careers, in order |
| `colors` | Career → colour (hex) |
| `levels` | The four experience levels: `[{code, label}]`, `EN` Entry … `EX` Executive |
| `meta` | Notes on where the numbers come from, copied into `story.json` |
| `_about` | Describes the file |

### Official tables (BLS, O*NET, Census)

These are unchanged downloads in the publishers' own formats; the table lists the fields the scripts read.

| File | Fields used |
|---|---|
| `projections/2025-35/occupation.xlsx`, Table 1.2 | Occupation title and code, employment 2025 and 2035 (thousands), employment change 2025–35 (%), occupational openings 2025–35 (annual average, thousands), median annual wage 2025 (USD) |
| `projections/2025-35/occupation.xlsx`, Table 1.10 | Occupational transfer rate 2025–35 (annual average, %): how often workers leave for another occupation |
| `projections/2016-26/occupation.xlsx`, Table 1.2 | Occupation title and code, employment 2016 (thousands), occupational openings 2016–26 (annual average, thousands) |
| `oews-state/oesm24st.zip`, `oesm25st.zip` (`state_M{year}_dl.xlsx`) | `PRIM_STATE` (state), `OCC_CODE`, `OCC_TITLE`, `TOT_EMP` (jobs), `A_MEDIAN` (median annual wage), `LOC_QUOTIENT` (location quotient) |
| `oews/oesm15in4.zip` … `oesm25in4.zip` (`natsector_M{year}_dl.xlsx`) | `naics`, `naics_title` (industry sector), `occ_code`, `occ_title`, `tot_emp` (jobs), `a_mean`, `a_median` (mean and median annual wage). `**` = suppressed, `#` = top-coded wage. |
| `onet/db_31_0_text.zip` (`Work Context.txt`) | `O*NET-SOC Code`, `Element Name` (the question), `Scale ID` (`CTP` = share of respondents in each of 3 answer categories, used for Duration of Typical Work Week; `CXP` = the same for 5 categories, used for the other three questions), `Category` (the answer), `Data Value` (% of respondents giving that answer), `N` (respondents), `Date`, `Domain Source` (incumbents or occupational experts) |
| `census/cb_2024_us_state_20m.zip` (shapefile) | `STATEFP` (state FIPS code), `STUSPS` (state abbreviation), `NAME`, and each state's outline |
| `cps/cpsaat11b.xlsx` | Occupation and median age of the employed, 2025 |

## 2. Files the site loads (`data/`)

### `story.json` and `story-data.js`

The main dataset. `story-data.js` holds exactly the same data as `story.json` and sets `window.__STORY__`.

| Key | Fields |
|---|---|
| `meta` | `salaryScope`, `blsOutlook`, `stateData`, `geographyNote`: notes on the data; `sources`: source URLs |
| `families` | The six careers, in order |
| `levels` | `[{code, label}]`: the four experience levels |
| `familyData[career]` | Salary data, U.S. residents, 2024. `n`: salary records; `p10`, `q1`, `median`, `q3`, `p90`: salary percentiles (USD); `color`; `hist`: `[{lo, hi, count, pct}]`, $20k salary bins (lower and upper bound in USD, records, % of records); `roles`: the 10 most common titles, `[{title, records, description, responsibilities, skills}]` (`records` = salary records with that title, U.S. residents, 2024: the height of each pile on page 3; the texts come from `original/authored/role_texts.json`); `experience`: per level, `[{code, label, n, share, median}]` (records, % of records, median salary in USD) |
| `blsFamily[career]` | BLS projections 2025–35, summed over the career's occupations. `employment` (2025), `employment2035`, `growth` (% 2025–35), `openings` (job openings a year), `openingsPer1000` (openings a year per 1,000 jobs), `wageIndicator` (job-weighted average of the occupations' median annual wages, USD), `representativeCode` (the career's first occupation); `occupations`: `[{code, name, employment, employmentFuture, growth, annualOpenings, wage, family}]` |
| `geography[career]` | Jobs per state (page 4), one row per state with data: `[{state, name, employment, wageIndicator, locationQuotient}]`. `wageIndicator` is the job-weighted median annual wage (USD) and `locationQuotient` the BLS location quotient; both are `null` for the two careers whose numbers come from the BLS API, and `wageIndicator` is also `null` where BLS did not publish the wage. Optional: `codes` (the occupations summed), `suppressed` (codes BLS suppressed in that state, left out), `note` (a value filled in from May 2025) |
| `states` | `[{abbr, fips, name}]`: the 50 states and DC |
| `statePaths` | The map: `width`, `height` and `paths` (state abbreviation → SVG path of its outline) |

### `oews-industry.json` and `oews-industry.js`

Jobs and pay by industry, May 2015–May 2025 (page 8). The `.js` file holds the same data and sets
`window.OEWS_IND`.

| Key | Fields |
|---|---|
| `meta` | `source`, `built`, `periods` and `familyCodes` (the SOC codes used in each period), `breaks` (where a career's occupation list changes), `fields`, `caveat` |
| `sectors` | NAICS sector code → `{title, short}` (20 sectors, `99` = government) |
| `years`, `families` | The years 2015–2025 and the six careers |
| `data[year][naics][career]` | `emp` (jobs), `mean` (employment-weighted mean annual wage, USD), `median` (employment-weighted average of the occupations' median wages, USD), `suppressed` and `topcoded` (codes left out), `occ`: `[{code, title, emp, median, mean}]` |
| `national[year][career]` | `{emp, mean, median}` summed over the 20 sectors |

### `work-feel.js`

O*NET 31.0 Work Context for page 5; sets `window.WORK_FEEL`.

| Key | Fields |
|---|---|
| `source`, `url`, `weights` | Source, link, and how occupations are weighted (by their BLS 2025 employment) |
| `categories` | The answers to each question, from low to high: `hours` (Duration of Typical Work Week: less than 40 / 40 / more than 40 hours), `contact` (Contact With Others), `pressure` (Time Pressure), `facetime` (Face-to-Face Discussions) |
| `survey` | SOC code → `{n, date, source}`: respondents, survey date, and who answered (incumbents or occupational experts) |
| `families[career][question]` | People out of 100 giving each answer, in the order of `categories` |

### `BLS_2016_26` (in `app.js`)

Page 12, the past ten years: `{career: [[SOC code, title, employment 2016 (thousands), job openings a year 2016–26 (thousands)]]}`.
