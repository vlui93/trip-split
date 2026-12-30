# Trip Split

Local-first bill splitter for trips and shared households. Live at https://vlui93.github.io/trip-split/. Public repo: github.com/vlui93/trip-split.

## Where things are
- `index.html` is the whole app. No build step.
- `Code.gs` is the Google Apps Script backend that sits in front of the user's own Google Sheet.
- `manifest.webmanifest`, `icon*` and `tools/mkicon.mjs` cover the home-screen install. `icon.svg` is the source; the PNGs are rendered from it.
- `README.md` has features, architecture and setup.

## Rules
This repo is public and deploys from GitHub Pages. Never commit keys, Sheet IDs, or real names and amounts.

Registry of all projects: `~/Claude/Projects/PROJECTS.md`. Update this project's row there when its status, location or remote changes.
