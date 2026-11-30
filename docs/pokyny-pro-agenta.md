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
| Image | `images/N.json` (encrypted with the day's password); image N is **piece N** of the final jigsaw | owner |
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

### Game size and full screen

- Base size of a game window is **640x360** (16:9). `gamesize.js` (`GameSize.pickGameScale(availW, availH, dpr)`, a
  pure function, tested by `tests/gamesize-test.html`) picks the size; `updateGameSize()` in `calendar.js` applies it by
  setting `--game-w`, `--game-h` (game panel and iframe) and `--dialog-w` on `#dayModal`. The dialog grows with the game.
- Rule: count the multiple k in **device pixels**: `x = min(availW*dpr/640, availH*dpr/360)`; if `x >= 1` then
  `k = floor(x)` and the CSS size is `k*640/dpr` (every game pixel is a whole number of device pixels, so it stays
  sharp at dpr 1.25 or 1.5; 1280 CSS px at dpr 1.25 holds 2.5x, so 2x = 1024 CSS px is shown). If `x < 1` (phone, narrow
  window) the game shrinks smoothly, keeping 16:9. Guard `MIN_FILL = 0.5`: a sharp size filling less than that share of
  the room would be refused; floor(x)/x > 0.5 for x >= 1, so it never fires by default. Do not change the base size.
- Room = viewport minus dialog margin (16), body padding, header, input row, toolbar and replay link (`dialogChromeHeight`;
  the wrong-password hint is absolutely positioned in the body padding so it never changes the size). Recomputed on open, `resize`, `visualViewport` resize, dpr change
  (`matchMedia` resolution query) and `fullscreenchange`.
- Full screen: the button `#fullscreenGame` calls `requestFullscreen` on `.game-shell` (the wrapper of the iframe, not
  the iframe), then `updateGameSize()` uses `innerWidth/innerHeight` and sets the variables on the shell. The button is hidden
  when `document.fullscreenEnabled` is false; it has `aria-pressed` and its text switches ("Celá obrazovka" /
  "Zavřít celou obrazovku"). After `fullscreenchange` focus returns to the iframe. `teardownGame()` exits full screen
  before removing the iframe. A game calling Godot's own fullscreen works too (`allow="fullscreen"`); the button state
  is not synced with that, by design.
- Godot side (see `pro-honzu.md`): Viewport 640x360, stretch mode `canvas_items`/`viewport`, aspect `keep`, scale mode
  `integer`; the export's `canvasResizePolicy` 2 (Adaptive, the default; day 1 has it) makes the canvas fill the
  iframe, so nothing in the export needs changing. Placeholder stubs are just centred.
- Test the pure function: `msedge --headless --dump-dom file:///<repo>/tests/gamesize-test.html` and look for
  `<title>PASS`. Real full screen cannot be automated in Chrome/Edge via CDP (no user activation); check by hand.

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

## Window animation (`okno/`, public)

A standalone page for the poster QR code: a room with an advent wreath (week N = N red candles, older ones
shorter) and a wordless 17 s story behind the window for each week, then "Otevřít kalendář" / "Přehrát znovu".
Procedural SVG plus the Web Animations API, no libraries, no images, no sound (about 60 kB).

- Public, part of every build (`okno` is in `DIRS` in `build.py`, so also in release): https://grafit.games/calendar/2026/okno/
  (staging: .../calendar/2026/okno/). The poster QR codes in `promo/` point there, so do not move it without regenerating
  them. It needs its own Open Graph meta and no `noindex`; `check.py` (`check_okno`) enforces this and that nothing says "demo".
- Colours and the week rule are reused, not copied: the page loads `../calendar.css` (variables) and `../themes.js`
  (`themeForDay`, `readThemeOverride`). The scene colours are `--o-*` in `okno.css`, one block per theme; when a palette
  in `calendar.css` changes, check them.
- Week: today in Prague (before 1 Dec week 1, after 24 Dec week 4). `?week=1..4`, `?day=N`, `?theme=...` always work;
  `?t=SECONDS` freezes the story at that time (use it for screenshots, `?t=17` is the end card); `?motion=1` plays it despite `prefers-reduced-motion`.
- The link to the calendar: on grafit.games `/calendar/` (`LIVE_CALENDAR_URL`/`LIVE_HOSTS` in `okno.js`, the one place to
  change), elsewhere `../` (also the no-JS `href` of `#cta`; `check_refs` needs it to resolve in the built site).
- Each story is a function `play(T)` in `SCENES` (`okno.js`); `T(name, [[seconds, {css}, easing], ...])` animates the
  element `data-n="name"`; `D` is the length. Keep animated elements few and use `transform`/`opacity`.

## Footer easter egg (`postavicky.js`)

Two characters live in the fixed, click-through, `aria-hidden` layer `#postavicky` (`calendar.css`, sprite sheets
`assets/postavicka-modra.png` and `postavicka-cervena.png` of the website, 9 frames of 12x20 px). The file is self-contained and
copied by `tools/build.py` (`FILES`); `calendar.js` knows nothing about it. Blue (arrows, Space) switches the string lights on at
the top of a wall, red (W A S D) switches them off; on the strip in the footer both push `#footerText`. Keep these rules:

- keys are ignored while an input is focused, a `<dialog>` is open (the game runs in an iframe there) or focus is inside
  `#puzzlePanel`; `preventDefault` only on keys they really use (Up/Down only while the blue one hangs on a wall);
- one `requestAnimationFrame` loop that sleeps when nothing moves and when the tab is hidden; physics is fixed at 60 Hz;
- the layer is hidden on touch-only devices (`hover: none` and `pointer: coarse`), and the light flicker is off under
  `prefers-reduced-motion`.

## Placeholders

While the real content does not exist, stand-ins keep the calendar testable end to end:

- `games/N/` contains a stub: a single `index.html` with `<meta name="placeholder">` that says
  "Zástupná hra dne N" (no loader, no `Build/`),
- `images/N.json` is an encrypted demo piece (a fragment of a Christmas tree in the week's palette; `puzzle-demo/pieces/N.png`, made by `tools/make_demo_pieces.py`),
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

- The final image puzzle is built in, but its content is not final: once all 24 days are unlocked the
  calendar opens `puzzle.js` (a canvas jigsaw, 4 pictures of 3x2 pieces; day N is piece N, the pictures
  are days 1-6, 7-12, 13-18 and 19-24) from the decrypted day images, and the final-code field appears
  only after the puzzle is solved (`PUZZLE_GATES_FINALE` in `calendar.js`). Pieces go wherever the
  player drops them (no per-piece check, no snapping); each picture is judged separately and the puzzle
  is solved when all four pictures are assembled right. The real pictures must be cut
  into 6 equal pieces each, named by day and square (the demo pieces are the reference). `puzzle-demo/`
  is a standalone page for the module (staging only).
- How the final one-word password is derived from the four pictures.
- Which character the player controls and the "box" of week 1.
