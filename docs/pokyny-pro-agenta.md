# Instructions for Claude agents: day content for the 2026 advent calendar

Read `CLAUDE.md` and `README.md` first. This file covers how to add or replace the content of a day
(game, image, finale) and what is still a placeholder. The human-facing version for the game author
is [pro-honzu.md](pro-honzu.md).

## Hard rules

- The repo is **public**. Never commit a password, a solution, a word list, or an unencrypted image
  or message. Plaintext lives in `private/` (gitignored) or outside the repo.
- Work on a branch `claude/<short-topic>` and open a pull request into `main`. Never push to `main`
  or `release`, never create or push `release`, never force-push.
- Do not write passwords into commit messages, PR descriptions, logs or chat. If you do not have the
  password list, ask the owner; do not guess or derive it.
- Do not add links from this repo to private notes of the owner.

## Content model

One day = three pieces, all keyed by the day number `N` (1 to 24):

| Piece | File(s) | Who makes it |
| --- | --- | --- |
| Game | `games/N/index.html` plus the engine and pack files Godot exported next to it (`*.js`, `*.wasm`, `*.pck`, `*.png`, `*.worklet.js`) | Honza (Godot 4 Web export) |
| Image | `images/N.json` (encrypted with the day's password) | owner |
| Password | one word, kept only in `private/secret.csv` (`day,password`) | owner |

Plus the finale: `messages/finale.json`, encrypted with the final password (`private/final-secret.csv`,
columns `code,message`).

### Game contract

All games this year are Godot 4 Web exports (Godot 4.7.2, single-threaded: thread support off, no
GDExtension; GitHub Pages cannot send the COOP/COEP headers a threaded export needs).
`calendar.js` shows `games/N/index.html` in an `<iframe allow="autoplay; fullscreen">` inside the
day's window and removes the iframe when the window closes (this stops the game and its audio). So the
contract is only:

- `games/N/index.html` exists and is a self-contained page that runs from a plain static server;
- every file it needs lies next to it in `games/N/` (Godot names them after the html: `index.js`,
  `index.wasm`, `index.pck`, `index.png`, icons, `*.worklet.js`). Do not rename them, and do not
  hard-code engine file names anywhere in the calendar or the tools: `build.py` copies the whole
  `games/N/` folder, whatever it contains, and `check.py` checks the links of every html page in it.
  This keeps the door open for sharing one engine between games later (not decided; do not implement
  it unasked);
- the game shows the day's one-word password to the player; the calendar never learns it.

Size: an export is about 40 MB of `.wasm` per game, so 24 games are roughly 1 GB. `check.py` prints
the size of `games/` and warns above 700 MB in total or 90 MB for one file (GitHub rejects files over
100 MB). Warnings are not errors.

### Shared engine (on since day 1)

Godot exports of the same version and template carry a byte-identical engine (`.js`, `.wasm`, two
`*.worklet.js`). It can live once in `games/_engine/<version>/` as `godot.js`, `godot.wasm`,
`godot.audio.worklet.js`, `godot.audio.position.worklet.js`, with each game keeping only `index.html`, its
`.pck` and icons. **It is switched on: day 1 defined `games/_engine/4.7.2/`.** When you add or replace a game,
run `python tools/share_engine.py N` after copying the export in; if it refuses (wasm differs), leave the
game standalone and tell the owner why. Never overwrite files in `games/_engine/<version>/`.

How it works (checked against the Godot 4.7.2 loader): `Engine.load(basePath)` fetches `<basePath>.wasm`,
`locateFile` maps the audio worklets and the js to `<basePath>.*`, and the pack is `mainPack` or
`<executable>.pck`. So only three things in `GODOT_CONFIG` change: `executable` becomes
`../_engine/<version>/godot`, `mainPack` is set to the game's own pack, and the `fileSizes` key of the wasm
follows the new path; the `<script src>` points to the shared `godot.js`. All paths are relative to
`games/N/index.html`, so the contract above still holds.

Tools:

- `python tools/share_engine.py N [--version V] [--dry-run]` does the conversion. The first game defines
  `games/_engine/V/` (its engine files are moved there); later games must be byte-identical (sha256) or
  the script refuses and changes nothing (the game stays standalone). Idempotent. It reads the export's file
  prefix from `GODOT_CONFIG`, so `index.*` and `advent-calendar.*` both work.
- `check.py` verifies for every `games/N/index.html` with a `GODOT_CONFIG` that the engine (`.wasm`, `.js`)
  and the pack it names exist, standalone or shared, and warns when a standalone game carries an engine
  identical to a shared one.
- `build.py` copies `games/_engine/` as a whole, for every `--through-day` (it belongs to no day). The
  engine files are public in the repo anyway; only the game's own `.pck` and `index.html` are held back.

Requirements on the author (Honza; the Czech version is in `pro-honzu.md`): exactly Godot 4.7.2 with the
official templates, a **release** export (Export With Debug off; a debug template has a different wasm),
the same Web export options in every game (Thread Support, Extensions Support and PWA off, Export Type
Regular, no Custom HTML Shell), no manual edits of `index.html` or the engine files. Games that need
threads, GDExtension or a custom template cannot share. To test a shared game, serve the whole `games/`
folder (`python -m http.server --directory games`, open `/N/`), and then in the calendar. Changing the Godot
version mid-calendar goes to a new `games/_engine/<version>/`, never over the existing one.

Passwords are **one word**. Both `calendar.js` (`normalizePassword`) and `encrypt-*.ps1` normalise:
strip diacritics, lower-case, remove all whitespace. So `Anděl`, ` ANDEL ` and `andel` are the same
password. Keep CSV passwords ASCII (PowerShell 5.1 `Import-Csv` mangles UTF-8 without BOM).

## Themes (four weeks of six days)

`themes.js` holds the ids and `startDay` (1, 7, 13, 19); `calendar.css` holds one palette block per
theme, used for the page (`:root[data-theme]`) and for the doors (`.door[data-theme]`). The palette
values are also tabulated in `pro-honzu.md`; **keep the two in sync** when you change one.
`SHOW_THEME_NAMES` is `false`: names are working labels and are not displayed.

## Placeholders

While the real content does not exist, stand-ins keep the calendar testable end to end:

- `games/N/` contains a stub: a single `index.html` with `<meta name="placeholder">` that says
  "Zástupná hra dne N" (no loader, no `Build/`),
- `images/N.json` is an encrypted picture of the number N in the week's palette,
- `messages/finale.json` is a stand-in message.

`placeholders.json` lists what is still a placeholder (`games`, `images`, `finale`). It is **not
deployed**. `python tools/check.py --site _site --release` fails while a day that is open today is
still listed there, so a stub cannot go live by accident. Staging (`check.py` without `--release`)
does not care.

`tools/make_placeholders.py` regenerates the stubs and the numbered images; it never overwrites a day
whose `games/N/` already has content.

## Replacing a game with the real build

1. Delete everything in `games/N/` (the stub) and put the Godot export in, as exported (`index.html`
   and its sibling files, nothing renamed). Do not touch other days' folders.
2. Remove `N` from `"games"` in `placeholders.json`.
3. Verify (below) and open a PR. Do not touch `images/N.json` for this; it is a separate piece.

## Replacing a placeholder image or the finale

Run PowerShell from the repo root, with the plaintext in `private/` (the owner's checkout holds it;
a git worktree has no `private/`, so pass absolute paths).

1. Put the image as `N.png` (or `.jpg`, `.webp`, `.svg`, `.gif`) in a folder, and the day's password in
   a CSV `day,password`. **Use a CSV and a folder that contain only the days you are changing**: each
   run draws new random salts, so re-encrypting all 24 days produces a diff on 24 files.
2. `powershell -File encrypt-image.ps1 -ImageFolder <abs folder> -PasswordsCsv <abs csv> -OutputFolder images`
   (a "Processed X entries" warning for a partial CSV is expected).
3. Remove `N` from `"images"` in `placeholders.json`.
4. Finale: `powershell -File encrypt-message.ps1 -InputCsv <abs csv> -OutputFile messages/finale.json`, then set
   `"finale": false` in `placeholders.json`.

Always check the result decrypts with the intended password before committing, without printing it.

## Verify before every commit

```bash
python tools/build.py --web <checkout of grafit-games-web> --out _site
python tools/check.py --site _site
```

`check.py` also checks: no half-done day (game without image or the reverse), every stub is listed,
the themes have palette blocks, storage keys carry the year, and nothing from `private/` is tracked.
Then try it in a browser through a local server (README, "Lokální náhled"; serve with
`--directory _site`, not with `_site` as the working directory); `?day=15` and `?theme=theme-3` work
while the date lock is off. Check that:

- the game loads in the day's window (iframe) without errors in the console, reacts to the keyboard
  without an extra click, and also works in a narrow window;
- closing the window stops the game and its audio (the iframe is removed);
- the right password (also typed in capitals or without diacritics) unlocks the day, and a wrong one
  does not.

To try a game on its own, serve its folder (`python -m http.server --directory games/N`); Godot web
exports do not run from `file://`.

## Going live (owner only)

Before the owner merges `main` into `release`, `check.py --release` must pass: the date lock
(`ENFORCE_SERVER_DATE_LIMIT`) is `true`, every open day is complete and no longer a placeholder. The
release workflow deploys only the days that are open today (Prague time), so a game must be on
`release` before its day. Never open or push `release` yourself.

## Not decided yet (do not assume)

- The final image puzzle: the plan is that day N's image becomes a piece of one of four weekly pictures
  (6 pieces per picture, assembled on a canvas after day 24). Until the design is settled, treat
  `images/N.json` as an ordinary image. A demo of the canvas is developed separately.
- How the final one-word password is derived from the four pictures.
- Which character the player controls and the "box" of week 1.
