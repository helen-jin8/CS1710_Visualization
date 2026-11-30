# Exploratory data analysis

The exploration and early data cleaning shown in the first milestones of the Process Book. The site does not use any
of these files: its data is built by the scripts in `../data/` (see `../README.md`).

| Notebook | What it does | By | Process Book |
|---|---|---|---|
| `salary_overview.ipynb` | Combines the two salary files, removes duplicate rows, and draws three charts: salary by job title, by experience level and by year | Marco | Milestone 2, pages 5–7 |
| `bls_cleaning.ipynb` | Cleans the BLS data: selects the data-related occupations (and a few related ones for comparison) and writes their May 2025 wages (OEWS) and 2025–35 projections to three CSV files: `bls_wages_clean.csv`, `bls_projections_clean.csv` and `bls_career_outlook_combined.csv` | Marco | Milestone 5 |
| `remote_and_company_size.ipynb` | Three charts: remote work and salary by experience level, salary by company size, and company size by experience level | Helen | Milestone 2, pages 8–9 |
| `countries_and_remote_trend.ipynb` | Three charts: the same job title across countries, fully remote vs on-site pay by year, and cross-border pay vs local coworkers | Daniel | Milestone 2, pages 10–11 |

## Original and recreated notebooks

`salary_overview.ipynb` and `bls_cleaning.ipynb` are the original notebooks, renamed but
otherwise unchanged, with their saved output. They read their input files from the folder they are run in, so to run
them again, copy these files next to them: `salaries1.csv` and `salaries2.csv` (from `../data/original/salaries/`),
`occupation.xlsx` (from `../data/original/projections/2025-35/`) and, for `bls_cleaning.ipynb`,
`national_M2025_dl.xlsx` (BLS OEWS national estimates, May 2025; not included).

The original code of Helen's and Daniel's charts was not kept, so `remote_and_company_size.ipynb` and
`countries_and_remote_trend.ipynb` were written for the final submission. They recompute the same
analyses from `../data/original/salaries/salaries2.csv`, the data the original charts used (all years and countries,
duplicate rows kept), and each section ends with a check that the results match the numbers printed in the Process
Book figures. They run as they are from this folder, with Python 3, pandas and matplotlib.
