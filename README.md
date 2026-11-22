# U.S. Data Career Explorer

A scroll-free, page-by-page story site about six data/tech career families.

## Run

Every way below shows exactly the same site. The pixel fonts come from Google Fonts, so the computer needs an internet
connection to show them.

**Quickest, on Windows or Mac:** double-click `index.html`. It opens in your default browser straight from the disk,
no server needed.

**With a small local web server** (needs Python 3):

- **Windows:** double-click `START_SITE.cmd`. A window opens and starts the server at http://127.0.0.1:8000/ (or at the
  next free port, 8001-8010, if another program uses 8000), and your browser opens the site as soon as the server
  answers. Close that window to stop the server. It finds Python as `python` or as the `py` launcher.
- **Mac:** open Terminal, type `cd ` (with a space), drag the project folder onto the Terminal window and press Return.
  Then run `sh START_SITE.sh` and open http://localhost:8000/ in your browser. Press Control-C in Terminal to stop the
  server. If macOS offers to install the command line developer tools (which include Python 3), accept and run the
  command again. Double-clicking `START_SITE.sh` in Finder usually opens it as text instead of running it.
- **Any system, by hand:** in the project folder run `python -m http.server 8000` (`python3 -m http.server 8000` on a
  Mac), then open http://localhost:8000/.

Why opening `index.html` from disk works: it loads the story data as a script, `data/story-data.js`, which sets
`window.__STORY__`, and `app.js` uses that. Browsers block a page opened from disk from reading `data/story.json`, which
`app.js` only fetches if `story-data.js` is missing.

## Story (current state)

Page order (the `pages` array in `render()` in `app.js`), 15 pages:

1. Cover
2. Welcome (the journey ahead: Jobs, Places, Workday, Pay, Industries, Levels, 2035, Summary)
3. What responsibility to land on? (career tree)
4. What place to land on? (map)
5. What kind of workday to land on? (a dashed line splits 100 bubbles, 1 bubble = 1 person: left = yes to the picked
   question (overtime, always with people: O*NET's "constant contact with others", weekly deadlines, talking in person
   every day: O*NET's "face-to-face discussions"), right = no; O*NET 31.0 Work Context)
6. What salary to land on? (salary game)
7. Which mountain do you land on? (pay quartiles)
8. Which industry pays the most, year by year? (industry galaxy)
9. Level up: from Entry to Executive (potion shop, a teaser for page 10)
10. Where is the pay, and where are the people? (one ring of 100 people by experience level; each block reaches out to its level's median pay)
11. Race to 2035: which career opens the most doors?
12. Which door stays open in 2035?
13. Why do some careers open more doors?
14. You made it! Unlock your summary (radar with 8 spokes, one per journey stop; Workday = "No overtime", the share working 40 hours or less)
15. References, data and team (last page: data sources with links, reading notes, team names in `TEAM` in `app.js`)

Page 5 was added on 2026-11-14; every later page moved up by one (the page constants `LEVEL_PAGE`, `LVMAP_PAGE`,
`WHY_PAGE`, `UNLOCK_PAGE`, the `PAGE_STORIES` keys, `NO_TITLE_INTRO`, `NO_NEXT_BUTTON` and the page numbers in `REFS`).

The old draft pages 14-22 (remote vs. on-site, experience, waterfall, future, Career Passport, references) were removed on 2026-11-09.

Code and files that no page used were removed on 2026-11-14: leftover functions of earlier chart drafts in `app.js`
and `cover.js`, CSS rules whose selectors match nothing, the unused data files `ext-data.js`, `ext-data.json`,
`company-size.json` and `h1b_raw.md`, and six cover images that no code loads. The site looks and works exactly as
before. `data/story-data.js` was kept and fixed instead: it set `window.STORY_DATA`, a name `app.js` never reads, and
now sets `window.__STORY__` (same data), which lets the site open straight from disk.

## Charts are drawn with D3

Every chart and picture on the site is drawn with D3 v7.9.0 (`lib/d3.v7.min.js`, loaded by `index.html` before
`cover.js` and `app.js`). D3 builds each SVG (`d3.create`, data joins), and D3 scales and shape tools (`d3.pie`,
`d3.line`, `d3.path`, `d3.pointRadial`) give the positions and shapes. The chart animations run on `d3.timer`, and the
salary line on page 7 is dragged with `d3.drag`. A page's HTML is still a template string: where a chart belongs, it
holds a placeholder from `d3Slot()`, and `setHtml()` / `mountD3()` in `app.js` put the D3-built node there. The switch
to D3 (2026-11-14) left every page looking exactly as before.

## Six career families

- Data Science & Analytics: Dot
- AI & Machine Learning: Nova
- Data Engineering & Architecture: Pip
- Software Engineering: Pixel
- Systems, Cloud & Security: Nimbus
- Data & Technology Management: Kit

## Folder layout

```
index.html, app.js, cover.js,      the site itself
styles.css, cover.css
START_SITE.cmd / .sh               local server launchers for Windows / Mac (see Run)
lib/d3.v7.min.js                   D3 v7.9.0 (d3js.org), draws every chart

assets/cover/                      cover-page character art
assets/fellows/                    character sprite frames, coins, dust, sparks
assets/favicon.svg                 the browser-tab icon (linked from index.html)

data/story-data.js                 main story data (salaries, jobs, map, careers) as a script that sets window.__STORY__;
                                   index.html loads it, so the site also works opened straight from disk
data/story.json                    exactly the same data as plain JSON; app.js fetches it only if story-data.js is missing
data/oews-industry.js              OEWS by industry for page 8 (window.OEWS_IND), built by data/build_oews_industry.py
data/oews-industry.json            the same data as JSON (written by the same script; the site loads the .js)
data/work-feel.js                  O*NET 31.0 Work Context for page 5 (window.WORK_FEEL), built by data/build_work_feel.py
data/original/                     the original data (aijobs.net salaries, BLS projections, OEWS and CPS, O*NET, Census
                                   state boundaries, the team's title mappings and role texts);
                                   what each file is: data/original/README.md
data/build_story.py                builds story.json and story-data.js from data/original/, and checks that the two hold
                                   the same data (--sync-js remakes story-data.js from story.json)
data/build_work_feel.py            builds work-feel.js from O*NET's Work Context.txt (build_all.py passes it in from
                                   data/original/onet/)
data/build_oews_industry.py        builds oews-industry.json and .js from data/original/oews/
data/build_bls_2016_26.py          page 12's BLS 2016–26 numbers (BLS_2016_26 in app.js) from data/original/
data/build_text_facts.py           checks the facts written in the page texts (pages 6, 13, 15) against data/original/
data/build_all.py                  rebuilds every data file from data/original/ and checks it against the site's files
```
