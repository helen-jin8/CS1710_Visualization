# U.S. Data Career Explorer

A page-by-page data story about six U.S. data/tech career families: where the jobs are, what they pay, how the
workday feels, which industries pay most, and which careers are projected to grow to 2035. The reader picks a
character on the cover and follows it through 15 pages of games and charts.

**Live site:** https://helen-jin8.github.io/CS1710_Visualization/

CS 171 (Harvard) final project.

## Requirements

| Package | Version | Used for |
|---|---|---|
| Python | ≥ 3.8 (3.10+ to rebuild data) | local web server; data build scripts |
| [D3](https://d3js.org) | 7.9.0 | all charts (bundled in `lib/d3.v7.min.js`, nothing to install) |
| pandas | ≥ 2.0 | data build scripts only |
| numpy | ≥ 1.24 | data build scripts only |
| openpyxl | ≥ 3.1 | data build scripts only |

The site is plain HTML / CSS / JavaScript: no npm, no build step.

## Run

```bash
git clone https://github.com/helen-jin8/CS1710_Visualization.git
cd CS1710_Visualization
python -m http.server 8000        # macOS: python3 -m http.server 8000
```

Open http://localhost:8000/ in your browser. (`sh START_SITE.sh` runs the same command. Double-clicking
`index.html` also works, since the data is loaded as a script rather than fetched.)

### Rebuilding the data (optional, prebuilt files are in the repo)

```bash
pip install pandas numpy openpyxl
python data/build_all.py            # rebuilds everything from data/original/ and checks it against the site's files
python data/build_story.py --write  # writes data/story.json and data/story-data.js
```

## Project structure

```
index.html                  the page; loads lib/d3, cover.js, app.js and the data scripts
app.js                      the whole story: all 15 pages, charts, games and navigation (section map below)
cover.js                    the cover page (character picker), called from app.js
styles.css, cover.css       styles for the story pages / for the cover
START_SITE.sh               runs python3 -m http.server 8000
lib/d3.v7.min.js            D3 7.9.0

assets/cover/               cover-page character art
assets/fellows/             character sprite frames, coins, dust, sparks
assets/favicon.svg          browser-tab icon

data/story-data.js          main dataset (salaries, jobs, map, careers); sets window.__STORY__
data/story.json             the same data as plain JSON (fetched only if story-data.js is missing)
data/oews-industry.js       employment and wages by industry, May 2015-2025, for page 8 (window.OEWS_IND)
data/oews-industry.json     the same data as JSON
data/work-feel.js           O*NET 31.0 Work Context shares for page 5 (window.WORK_FEEL)
data/build_story.py         builds story.json and story-data.js
data/build_work_feel.py     builds work-feel.js
data/build_oews_industry.py builds oews-industry.json / .js
data/build_bls_2016_26.py   the BLS 2016-26 numbers hard-coded as BLS_2016_26 in app.js (page 12)
data/build_text_facts.py    checks the facts written into the page texts against the source data
data/build_all.py           runs every build script and checks the output against what the site uses
data/original/              unchanged source data; data/original/README.md describes every file and field
```

### Section map of `app.js`

`app.js` is split into sections by `/* ---------- Page ... ---------- */` comment headers. Page order is the `pages`
array in `render()` at the bottom of the file; each page is one `render…()` function that returns the page's HTML,
with D3-built charts inserted through `d3Slot()` / `mountD3()`.

| Page | Title | Function | Section header |
|---|---|---|---|
| — | shared code: stage scaling, career names and colours, D3 helpers, side pager, page transitions | `fitStage`, `setPage`, `nav` | top of file, `D3` |
| 1 | Cover: pick your character | `renderCover` (→ `cover.js`) | — |
| 2 | Welcome: the journey ahead | `renderWelcome` | `Page 2: Welcome` |
| 3 | What responsibility to land on? (career tree) | `renderTree` | `What responsibility to land on?` |
| — | the story text shown under each page title | `PAGE_STORIES` | `Page stories (PAGE_STORIES)` |
| 4 | What place to land on? (choropleth map) | `renderMap` | `What place to land on?` |
| 5 | What kind of workday to land on? (100-person bubbles) | `renderFeel` | `Page 5: What kind of workday` |
| 6 | What salary to land on? (coin game) | `renderSalaryGame` | `What salary to land on?` |
| 7 | Which mountain do you land on? (pay quartiles) | `renderQuartiles` | `Which mountain do you land on?` |
| 8 | Which industry pays the most, year by year? (industry galaxy) | `renderGalaxy` | `Which industry pays the most` |
| 9 | Level up: Entry to Executive (potion shop) | `renderLevel` | `Page 9: Level up!` |
| 10 | Where is the pay, and where are the people? | `renderLvmap` | `Where is the pay, and where are the people?` |
| 11 | Race to 2035: which career opens the most doors? | `renderRace` | `Who reaches 2035 first?` |
| 12 | Which door stays open in 2035? (slope chart + flow) | `renderFlower` | `Which door stays open in 2035?` |
| 13 | Why do some careers open more doors? | `renderWhy` | `Page 13: Why do some careers` |
| 14 | You made it! Unlock your summary (radar) | `renderUnlock` | `Page 14: You made it!` |
| 15 | References, data and team | `renderCredits` | `Page 15: References, data and team` |

Sections are not all in page order in the file (page 8, the galaxy, sits after page 12); search by function name or
section header.

## Data

Source data and field descriptions: [`data/original/README.md`](data/original/README.md). Sources: aijobs.net
salaries, BLS Employment Projections 2025-35 and 2016-26, BLS OEWS (state and industry), O*NET 31.0 Work Context,
Census 2024 state boundaries, plus the team's job-title mappings and role texts.

## Career families and their characters

Data Science & Analytics (Dot) · AI & Machine Learning (Nova) · Data Engineering & Architecture (Pip) ·
Software Engineering (Pixel) · Systems, Cloud & Security (Nimbus) · Data & Technology Management (Kit)
