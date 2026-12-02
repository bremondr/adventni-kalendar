# promo/ – QR kódy a plakát k animaci „okno do adventu“

Nic z `promo/` se nenasazuje na web (`tools/build.py` ho nekopíruje). Cíl všech QR kódů je animace v [`okno/`](../okno/).

## Adresy

| Co | Adresa |
|---|---|
| ostrá | <https://grafit.games/calendar/2026/okno/> |
| na plakát | <https://grafit.games/calendar/2026/okno/?utm_source=plakat> (stejná stránka, jen se jménem zdroje, aby Simple Analytics rozlišil návštěvy z papíru; v dashboardu je jako zdroj `plakat`) |
| Grafický večer 1. 12. 2026 | <https://grafit.games/calendar/2026/okno/?utm_source=graficky-vecer> (zdroj `graficky-vecer`, stejný princip jako u plakátu) |
| televize (OG obrázek 16:9 na obrazovku) | <https://grafit.games/calendar/2026/okno/?utm_source=televize> (zdroj `televize`) |
| staging (zkoušení) | <https://bremondr.github.io/adventni-kalendar/calendar/2026/okno/> |

Tlačítko na konci příběhu vede na `/calendar/` (grafit.games) nebo `../` (jinde); viz README v kořeni, kapitola Okno.

## QR kódy (`qr/`)

`okno-plakat.{svg,png}` (QR na plakáty, s `?utm_source=plakat`, verze 5, 37 modulů), `okno-produkce.{svg,png}` (bez parametru, verze 4)
a `okno-staging.{svg,png}`: korekce chyb Q, tichá zóna 4 moduly (je součástí obrázku),
černá na bílé, bez loga, PNG 2009×2009 px. **Na tisk používej SVG** (vektor, ostré v libovolné velikosti).

Obnova po změně adresy: uprav `TARGETS` v `make_qr.py` a spusť

```powershell
pip install segno        # jediná závislost, po instalaci jde skript spustit i bez internetu
python promo/make_qr.py
```

**Před tiskem vždy otestuj QR telefonem z vytištěného papíru** (ideálně dvěma různými telefony, z odstupu odpovídajícího
tomu, odkud se bude číst). Zkontroluj, že se otevře správná stránka. Automaticky bylo ověřeno jen dekódování obrázků
(OpenCV), ne tisk ani telefon. Pozor: QR s kratší adresou je jednodušší a čitelnější, adresu proto bez důvodu neprodlužuj.

## OG obrázek s QR (`og/`)

`og/og-advent-2026-qr-graficky-vecer.png` (1200 × 630) je OG obrázek kalendáře (`og/og-advent-2026.png`, kopie z
`grafit-games-web/assets/`), u kterého je textový sloupec posunutý nahoru a vlevo dole je QR `?utm_source=graficky-vecer`
(bez popisku, mimo obrázek okna). Texty se přesouvají jako hotové pixely, písmo zůstává stejné.
Druhá varianta, `og/og-advent-2026-qr-televize-16x9.png` (1920 × 1080, 16:9), je na obrazovku a má QR s `?utm_source=televize`
(větší QR; 16:9 vznikne protažením pruhu čisté oblohy o 45 px, pak se obrázek zvětší, takže je o něco měkčí než originál).
První varianta je na promítání a sdílení z Grafického večera; **nepatří do `og:image`** webu (tam zůstává bez QR). Obnova:
`pip install pillow segno numpy opencv-python-headless`, pak `python promo/og/build.py`.

### Leták z televizního plakátu (`og/letak.py`)

`og/out-letak/letak-a3.{pdf,png}` (420 × 297 mm) a `letak-a4.{pdf,png}` (297 × 210 mm) jsou na šířku, 300 dpi. Je to televizní plakát
protažený na poměr A (`python promo/og/build.py` udělá základ `_letak-base.png` bez QR, `python promo/og/letak.py` ho zvětší a dokreslí
QR `?utm_source=letak`, zdroj `letak` v Simple Analytics). QR je velký 95 mm (A3) a 69 mm (A4), kreslí se až po zvětšení, takže je ostrý.
Scéna a text jsou rastr 1200 px zvětšený na tisk, proto je o něco měkčí než vektor (poznat jde u textu zblízka). Bez spadávky.
**Před tiskem otestuj QR telefonem z papíru.**

## Plakát (`poster/`)

Zdroj: `poster/poster.html` (CSS) + `poster/build.py` (dosadí obsah a velikost, vykreslí přes headless Edge).
Obě velikosti jsou ze stejného zdroje, všechno je v jednotkách 1 % šířky ořezu, takže A4 je přesná zmenšenina A3.

```powershell
python promo/poster/build.py          # cesta k Edge je v build.py, jinak --edge "C:\...\msedge.exe"
```

Výstup v `poster/out/`:

- `plakat-a-a3.pdf`, `plakat-a-a4.pdf` – **varianta A**: velká scéna (okno, týden 4, noc) a QR dole,
- `plakat-b-a3.pdf`, `plakat-b-a4.pdf` – **varianta B**: čistě typografická, QR uprostřed,
- `nahled-a.png`, `nahled-b.png` – náhled celé stránky včetně ořezových značek.

Tisková stránka PDF = formát + 10 mm na každé straně (A3 → 317 × 440 mm, A4 → 230 × 317 mm). Pozadí přesahuje ořez o
**3 mm** (spadávka), **ořezové značky** jsou v tom okraji, text a QR jsou nejméně **5 mm** uvnitř ořezu.
Tiskárně řekni, že PDF obsahuje spadávku a značky; pokud tiskne bez nich, ořízni podle značek nebo dej `--slug` pryč
(upravit `SLUG` v `build.py` a značky). Barvy jsou RGB (Edge neumí CMYK); tiskárna je převede, tmavě modrá může vyjít tmavší.

Scéna `poster/scena.png` je snímek stránky `okno/?week=4&t=9` (headless Edge, 2× zvětšení, ořez na okno). Obnova: vyrenderuj
stránku znovu (`--screenshot`, okno 1200×1800, `--force-device-scale-factor=2`) a ořízni horních 60 % scény.
`poster/logo-grafit.png` je logo z `grafit-games-web/assets/logos/`.

Obsah plakátu (texty, datum a místo akce) je natvrdo v `poster/build.py`.

## DEMO leták (`flyer/`)

Zkušební tisk s QR na **staging** (`qr/okno-staging.*`), výrazně označený červeným razítkem „DEMO – staging, není ostrá verze“
a popiskem „QR vede na zkušební verzi“. Obsah jako plakát, kratší. Není to ostrý materiál, nerozdávat jako finální.

```powershell
python promo/flyer/build.py      # A5 + A4 -> promo/flyer/out/ (používá pomocné funkce z poster/build.py)
```

Výstup: `letak-demo-a5.pdf`, `letak-demo-a4.pdf` (ze stejného zdroje `flyer/flyer.html`, spadávka 3 mm, ořezové značky,
text min. 5 mm od ořezu; stránka PDF = formát + 10 mm kolem) a `nahled-demo.png`. Platí to samé co u plakátu:
QR z tisku otestuj telefonem. Scéna a logo se berou z `poster/`.
