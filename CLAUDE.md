# Adventní kalendář: instructions for agents

- This repo is **public**. Never commit passwords, solutions or unencrypted images/messages.
  Those live in `private/` (gitignored) or outside the repo.
- Work on a branch `claude/<short-topic>` and open a pull request. Never push to `main` or
  `release`, never force-push.
- The live site only ever gets the days that are open today (Prague time): `release.yml` runs on every
  push to `release` and hourly in December and builds with `--through-day auto` from the `release`
  branch. Keep `main` and `release` in sync by merging `main` into `release`.
- A merge to `main` publishes the staging site. A push or merge to `release` puts the calendar
  live on grafit.games (commits to `calendar/2026/` in `bremondr/grafit-games-web`). Only the
  owner decides when. Never create or push the `release` branch yourself.
- Before a commit: `python tools/build.py --web <grafit-games-web checkout> --out _site` and
  `python tools/check.py --site _site` must pass (see README, "Lokální náhled").
- Every game is a Godot 4 web export (single-threaded): `games/N/index.html` plus the engine and pack
  files next to it, shown in an iframe by the calendar. Do not hard-code engine file names.
- Do not add links from this repo to private notes of the owner.
- Adding or replacing the content of a day (game, image, finale), placeholders, passwords: read
  `docs/pokyny-pro-agenta.md`. Game author's instructions (Czech): `docs/pro-honzu.md`.
- `placeholders.json` lists stand-in content that must not go live; keep it up to date when you replace
  something (`tools/check.py --release` enforces it). Never put passwords or word lists in the repo.
