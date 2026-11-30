# U.S. Data Career Explorer

A scroll-free, page-by-page story site about six data/tech career families.

**Website:** https://helen-jin8.github.io/CS1710_Visualization/

CS171 final project by Marco Ren, Helen Jin and Daniel Wei. The site is plain HTML, CSS and JavaScript with D3: there
is nothing to install or build. The process book (`Process Book.pdf`) and a walkthrough video
(`Data Story Walkthrough.mp4`) are in the folder above this one.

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

## Libraries and external resources

| What | Version | Used for | How it is loaded |
|---|---|---|---|
| [D3.js](https://d3js.org) | 7.9.0 | Draws every chart and picture on the site | Included in this folder: `lib/d3.v7.min.js` |
| Google Fonts: Press Start 2P, Silkscreen, VT323 | | The pixel-art fonts | Linked in `index.html` from fonts.googleapis.com (needs internet) |
| Python 3 `http.server` | standard library | The optional local web server (`START_SITE.cmd` / `.sh`) | Comes with Python |
| pandas, numpy, openpyxl | | Only the data scripts in `data/` (Python 3.10+) | `pip install pandas numpy openpyxl` |
| Jupyter, matplotlib (with pandas) | | Only the exploratory notebooks in `eda/` | `pip install notebook matplotlib pandas` |

No other JavaScript library or framework is used.

**Our code and third-party code.** Written for this project: `index.html`, `app.js`, `cover.js`, `styles.css`,
`cover.css`, the launchers `START_SITE.cmd` / `.sh`, the Python scripts in `data/` and the notebooks in `eda/`. Third-party: `lib/d3.v7.min.js`
(the D3 library) and the Google Fonts. The data comes from public sources (aijobs.net, U.S. Bureau of Labor Statistics,
O*NET, U.S. Census Bureau), listed with links in `data/original/README.md` and on the site's last page.

## Rebuild the data

The site already includes its processed data files (`data/story-data.js`, `data/oews-industry.js`,
`data/work-feel.js`), so this is only needed to reproduce them from the original downloads, which are all included in
`data/original/` (each file and its source: `data/original/README.md`).

1. Install Python 3.10+ and the packages: `pip install pandas numpy openpyxl`.
2. From this folder run `python data/build_all.py` (`python3` on a Mac). It rebuilds every data file in a temporary
   folder and checks it against the files the site uses; it writes nothing. To write the files, run the scripts one
   by one (for example `python data/build_story.py --write`); the table in `data/original/README.md` lists what each
   script builds.

## Story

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

### Storytelling arc

Main message: choosing a data career is not only about salary; pay, workday, experience level and future job openings
have to be weighed together.

The story asks one question on the cover, "Which data career is the best bet?", and follows Brent Dykes' data
storytelling arc in four phases. The storyboard (`Storyboard.png`, in the folder above this one) shows the same phases:

| Phase | Pages | What the reader gets |
|---|---|---|
| **Setting** | 1–2 | The question on the cover. The reader picks one of six pixel-art fellows, each a career family, and the Welcome page maps the eight stops ahead. |
| **Rising insights** | 3–10 | Six stops, one insight each, and today's leaderboard forms. Jobs (3): one career is many job titles; the page shows its 10 most common, each a different day's work. Places (4): California holds the most tech jobs in five of the six careers; Texas leads in Data Engineering. Workday (5): 84 of 100 software engineers work a plain 40-hour week; managers work the longest. Pay (6–7): AI & ML pays the most, a $175K median; Data Science the lowest. Industries (8): Information pays the most in five of the six careers, while Professional & Technical Services hires the most, so the biggest employer is not the best payer. Levels (9–10): AI & ML leads at every level, and Software has the most jobs, 2.0 million. On today's numbers, the favourites are AI & ML and Software. |
| **Aha moment** | 11–13 | Now look ahead. The race to 2035 ranks the six careers on job openings a year per 1,000 jobs: Data Science, nowhere on today's leaderboard, has the most, 81 a year, and grows 27%; Software, the biggest career, finishes near the back. The doors page compares this with the past ten years, and the why page gives the reasons. The lesson: pay and job counts describe today; where a career is heading is a different ranking, and it matters just as much. |
| **Resolution and action** | 14 | The summary radar shows eight axes per career, covering every stop of the journey. The reader compares two careers on the radar and chooses the one that interests them. Page 15 then lists the data sources, the team and the site link. |

## Charts are drawn with D3

Every chart and picture on the site is drawn with D3 v7.9.0 (`lib/d3.v7.min.js`, loaded by `index.html` before
`cover.js` and `app.js`). D3 builds each SVG (`d3.create`, data joins), and D3 scales and shape tools (`d3.pie`,
`d3.line`, `d3.path`, `d3.pointRadial`) give the positions and shapes. The chart animations run on `d3.timer`, and the
salary line on page 7 is dragged with `d3.drag`. A page's HTML is still a template string: where a chart belongs, it
holds a placeholder from `d3Slot()`, and `setHtml()` / `mountD3()` in `app.js` put the D3-built node there.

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
data/DATA_FIELDS.md                what every field in the original data and in the site's data files means
data/build_story.py                builds story.json and story-data.js from data/original/, and checks that the two hold
                                   the same data (--sync-js remakes story-data.js from story.json)
data/build_work_feel.py            builds work-feel.js from O*NET's Work Context.txt (build_all.py passes it in from
                                   data/original/onet/)
data/build_oews_industry.py        builds oews-industry.json and .js from data/original/oews/
data/build_bls_2016_26.py          page 12's BLS 2016–26 numbers (BLS_2016_26 in app.js) from data/original/
data/build_text_facts.py           checks the facts written in the page texts (pages 6, 13, 15) against data/original/
data/build_all.py                  rebuilds every data file from data/original/ and checks it against the site's files

eda/                               exploratory notebooks from the early milestones (not used by the site); what each
                                   one is: eda/README.md
```
