# Pro Honzu: jak dodat hru do adventního kalendáře 2026

Tohle je návod pro tebe, který děláš hry. Technická část pro Claude agenty je v
[pokyny-pro-agenta.md](pokyny-pro-agenta.md); můžeš ji klidně dát svému Claude, když s ním hru
připravuješ.

## Co potřebujeme

Kalendář má 24 dní a **každý den má jednu hru**. Hra se hraje v okně uvnitř kalendáře. Když ji hráč
dohraje, hra mu ukáže **jedno slovo**. To slovo hráč napíše do pole pod hrou a tím odemkne obrázek dne.

- Slovo je vždy **jedno** (ne věta, ne dvě slova).
- Hráč smí psát velkými i malými písmeny a **bez diakritiky** (anděl = Andel = ANDEL). Hra může slovo
  ukázat s diakritikou, jak se píše správně.
- **Slovo pro tvoji hru dostaneš od Ondry soukromě** (seznam všech 24 dnů). Nikdy ho nedávej do repozitáře,
  do popisu pull requestu ani do commit zprávy: repozitář je veřejný.
- Na tom, jak hra slovo ukáže, se můžeš svobodně rozhodnout: nápis na konci, odměna za splnění levelu,
  písmena sbíraná během hry. Důležité je, aby slovo hráč na konci opravdu znal.

Pozor: slovo bude ve tvém exportu přítomné (hra ho přece ukazuje), takže ho s dost snahy najde i ten,
kdo export rozbalí. Bereme to jako přijatelné. Jestli chceš slovo trochu zamaskovat (třeba
poskládat ho za běhu z kousků), neublíží to, ale není to nutné.

## Termíny

Hra dne N se na ostrý web dostane po půlnoci dne N, ale jen když už **leží v repozitáři ve větvi
`release`**. Prakticky: **hotovou hru dej do repozitáře nejpozději den předtím** (v pondělí
30. 11. už musí být den 1 připravený na kontrolu, Ondra ho pak pošle do release). Co v release ještě
chybí, se prostě nenasadí, tedy hráči tam uvidí pole bez hry. Hodinový běh den odemkne sám.

## Týdenní témata a barvy

24 dní je rozdělených na čtyři týdny po šesti dnech. Každý týden má vlastní náladu a barevnou paletu;
stránka kalendáře i dvířka týdne se podle ní přebarvují. Ať hra vizuálně k týdnu sedí (nemusí být
pixel-perfect, ale barvy a nálada ano). Náladu a „bednu“ z pracovních poznámek berem jako zadání:

| Týden | Dny | Nálada | Bedna ve hře |
| --- | --- | --- | --- |
| 1 | 1 až 6 | podzimní tématika, mlha, oranžové barvy, padá listí | zatím neurčeno |
| 2 | 7 až 12 | přízemní mrazíky, očekávání zimy | sklizeň nebo obecná bedna |
| 3 | 13 až 18 | je nasněženo, led je ještě křehký a propadá se | koule na sněhuláka |
| 4 | 19 až 24 | hluboká zima, bílá zimní nostalgie, led leduje | dárečky |

Zdroj pravdy pro barvy je `calendar.css` (palety `theme-1` až `theme-4`). Nejdůležitější hodnoty:

| Týden | Pozadí | Světlý text | Tlumený text | Akcent | Světlý akcent | Dvířka (od, do) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `#1f2422` | `#ece3d0` | `#aeb4a2` | `#e8943a` | `#f2b872` | `#4b5750`, `#252c29` |
| 2 | `#141c26` | `#e3edf5` | `#9fb4c8` | `#bfe3ff` | `#e6f4ff` | `#3d566e`, `#1b2a3a` |
| 3 | `#0d2630` | `#f0fbff` | `#9ccfdb` | `#a8f0ff` | `#dcfaff` | `#2f7f95`, `#154554` |
| 4 | `#0b1226` | `#fff7e0` | `#b5bde0` | `#f6c453` | `#ffe2a0` | `#2c3f86`, `#141c44` |

Palety vznikly z pracovní palety sheltzy32 (<https://lospec.com/palette-list/sheltzy32>). Pokud máš
moodboard nebo vlastní grafiku, budeme rádi, když sedí k těmto barvám.

Dosud nerozhodnuté: **jakou postavu hráč ovládá** a seznam her se screenshoty, které využijeme. To řeší
Ondra, napíše ti.

## Technické zadání (Godot 4, Web export)

Letos jsou **všechny hry z Godotu 4** (web export). Kalendář hru ukáže v okně jako iframe se stránkou
`games/<číslo dne>/index.html`, takže hra je samostatná webová stránka.

### Nastavení exportu

- Verze **Godot 4.7.2** (stejná jako v ukázkové hře dne 1). Ať jsou všechny hry z jedné verze.
- `Project > Export > Web`, **vypni „Thread Support“** (jednovláknový export). GitHub Pages neumí
  posílat hlavičky COOP/COEP, které vícevláknový export potřebuje, a hra by se nespustila.
- **Bez GDExtension** (ty by vyžadovaly vlákna).
- Základní rozlišení hry je **640×360** (16:9) a kalendář ji ukazuje v celočíselném násobku; nastavení
  v Godotu je v kapitole „Velikost hry“ hned níže.
- Ovládání z klávesnice a myši, ideálně i dotyk.

### Velikost hry

**Základní rozměr okna hry je 640×360 (16:9).** Kalendář hru zobrazí v celočíselném násobku k
(k × 640 × k × 360) a vybere největší, který se vejde na obrazovku, takže pixel art zůstane ostrý:

| Obrazovka (CSS px, zoom 100 %) | hra v okně dne | hra na celou obrazovku |
| --- | --- | --- |
| 1920×1080 | 2× (1280×720) | 3× (1920×1080) |
| 1920×1200 | 2× (1280×720) | 3× (1920×1080), nahoře a dole černý pruh |
| 2560×1440 | 3× (1920×1080) | 4× (2560×1440) |
| 1366×768 | 1× (640×360) | 2× (1280×720) |
| telefon na výšku | plynule zmenšená, stále 16:9 | – (iPhone fullscreen neumí) |

Okno dne se podle toho roztáhne (na 1920×1080 se do okna vejde 1280×720; na větších obrazovkách víc).
Kolem hry je černo. Když se neceločíselný násobek nevejde ani jednou (telefon, úzké okno), hra se zmenší
plynule se zachováním poměru 16:9. Na displejích se zoomem 125 % nebo 150 % se násobek počítá ve
fyzických pixelech (jinak by se pixely rozmazaly), takže hra může být o chlup menší než dostupné místo.

**Tlačítko „Celá obrazovka“** pod hrou přepne na celou obrazovku (zpět tlačítkem nebo klávesou Esc);
platí tentýž násobek vůči rozměru obrazovky. Tlačítko se nezobrazí, kde to prohlížeč neumí (iPhone).
Zavření okna dne celou obrazovku ukončí. Po přepnutí tam i zpět se klávesnice vrací do hry.

**Co nastavit v Godotu** (`Project > Project Settings`, zapni „Advanced Settings“):

- `Display > Window > Size > Viewport Width` = **640**, `Viewport Height` = **360**.
- `Display > Window > Stretch > Mode` = **`canvas_items`** (nebo `viewport` pro čistý pixel art bez
  vyhlazení; u `canvas_items` nastav textury na `Nearest`), `Aspect` = **`keep`**,
  `Scale Mode` = **`integer`** (od Godotu 4.3, je i v 4.7.2). S ním Godot sám vykreslí hru v největším
  celém násobku a zbytek nechá černý; kalendář mu dává přesně celočíselný násobek, takže je ostrá i bez
  černých okrajů.
- Plátno se v exportu přizpůsobí oknu: v `GODOT_CONFIG` v `index.html` je `"canvasResizePolicy":2`
  (Adaptive, výchozí v Godotu 4.x, hra 1 ji tak má) a stránka má `#canvas` na celé okno. Hra tedy vyplní
  iframe, jehož velikost nastavuje kalendář. **Nic v exportu nastavovat ani upravovat nemusíš** (a
  `index.html` neupravuj).
- Hru nech reagovat na změnu velikosti (to dělá stretch sám); neukládej si velikost okna napevno.

**Celá obrazovka z Godotu** (`DisplayServer.window_set_mode(WINDOW_MODE_FULLSCREEN)` nebo klávesa v
tvé hře): iframe má `allow="fullscreen"`, takže to funguje a hra se roztáhne přes celou obrazovku
v prohlížeči (stejným Fullscreen API, jen bez našeho pravidla velikosti: plátno vyplní celou obrazovku,
s `Scale Mode = integer` dopočítá Godot násobek sám). Funguje to ale jen po kliknutí nebo stisku klávesy
hráče (pravidlo prohlížečů), ne při startu hry. **Doporučení:** vlastní tlačítko na fullscreen ve hře
nedělej, použije se to z kalendáře (hráč ho tak najde na stejném místě u všech her). Pokud ho přesto máš,
je to v pořádku; Esc a návrat zvládne prohlížeč. Při přepnutí z Godotu se tlačítko v kalendáři nezmění
(je to jiný prvek než ten, který je v celé obrazovce).

**Zástupná hra** (`index.html` s nápisem „Zástupná hra dne N“) se v okně jen vystředí; rozměr nemění.

### Kam exportovat

Exportuj rovnou do **`games/<číslo dne>/`** a hlavní soubor pojmenuj **`index.html`**. Godot pojmenuje
ostatní soubory podle jména html (`index.js`, `index.wasm`, `index.pck`, ...). **Nic nepřejmenovávej**,
nech všechno, jak to Godot vyexportoval. Do `games/<N>/` patří **všechno ze složky exportu**:
`index.html`, `.js`, `.wasm`, `.pck`, `.png` (náhled a ikony) a `*.audio.worklet.js` /
`*.audio.position.worklet.js`.

```text
games/7/
  index.html
  index.js
  index.wasm
  index.pck
  index.png
  index.icon.png
  index.apple-touch-icon.png
  index.audio.worklet.js
  index.audio.position.worklet.js
```

(Ukázková hra dne 1 má místo `index` jméno projektu, např. `advent-calendar.js`. To je v pořádku:
důležité je, aby `index.html` ukazoval na soubory, které leží vedle něj.)

### Ikona hry

Ikonka v záložce prohlížeče (u přímého odkazu na hru) je ta, kterou Godot vygeneruje z ikony projektu.
Dej do každé hry naši: [`docs/ikona/ikona-hry.png`](ikona/ikona-hry.png) (modrá postavička, 256×256,
průhledné pozadí). V Godotu: `Project > Project Settings > Application > Config > Icon`, a v exportu
`Web` nech `Icon` prázdné (použije se ikona projektu). Export z ní sám udělá `*.icon.png` a
`*.apple-touch-icon.png`; nech je ležet vedle `index.html`. Výchozí ikona Godotu (robot) je jen zástupná.

### Jak hra ukáže slovo

Hra na konci ukáže hráči **jedno slovo**: nápisem na obrazovce, odměnou za level nebo poskládaným
z písmen sbíraných během hry. Hráč ho přepíše do pole pod hrou. Kalendář slovo nezná a hra mu ho
nepředává.

### Velikosti

- Godot web export má **`.wasm` kolem 40 MB na hru** (engine) plus `.pck` s daty hry. 24 her je tedy
  zhruba **1 GB**, což je na hranici toho, co GitHub unese (repozitář i Pages doporučují držet se pod
  zhruba 1 GB). Jeden soubor v repozitáři nesmí přesáhnout 100 MB.
- Proto je připravené **sdílení enginu** mezi hrami (jedno `.wasm` pro všechny), viz další kapitola.
  Sdílení je **zapnuté od hry dne 1**: každá další hra se s tím enginem porovná a sdílí ho.
- `tools/check.py` vypíše celkovou velikost `games/` a **varuje** nad 700 MB celkem nebo nad 90 MB
  u jednoho souboru (jen varování). Držet `.pck` malé (komprimované textury a zvuky) pomáhá.

## Sdílený engine (co od tebe potřebujeme)

Engine (`.js`, `.wasm` a dva audio worklety) je u všech her **stejný soubor**, pokud jsou hry z téže verze
Godotu a ze stejné export šablony. Místo 24 kopií (~40 MB každá) může být jedna ve
`games/_engine/4.7.2/` a každá hra si ponese jen vlastní `index.html`, `.pck` a ikony. Nástroje na naší
straně jsou hotové (`tools/share_engine.py`, kontroly v `tools/check.py`); **aby to fungovalo, musí být
tvoje exporty opravdu bajt po bajtu stejné v částech enginu**. Co k tomu potřebujeme:

1. **Přesně Godot 4.7.2** a **oficiální export šablony** té verze (stažené v editoru:
   `Editor > Manage Export Templates`). Žádné vlastní buildy a žádná jiná verze, ani patch. Verzi
   během kalendáře neměň; kdyby to bylo nutné, ozvi se (viz poslední bod).
2. **Release export, ne debug.** V dialogu exportu **vypni „Export With Debug“** (nebo exportuj přes
   `--export-release`). Debug šablona má jiný `.wasm`.
3. **Stejné nastavení Web exportu u všech her:** `Variant > Thread Support` vypnuto, `Extensions Support`
   vypnuto, `Progressive Web App` vypnuto (žádný service worker), `Export Type` Regular, `Custom HTML Shell`
   prázdné. Do `Head Include`, ikon a úvodního obrázku můžeš dát, co chceš: to nemění engine.
4. **Nic ručně neupravuj** v `index.html` a v souborech enginu. Skript počítá se standardním výstupem Godotu
   (řádek `const GODOT_CONFIG = …` a značka `<script src="….js">`).
5. **Jak to udělat:** exportuj do `games/<N>/` jako dosud a spusť
   ```bash
   python tools/share_engine.py <N>
   ```
   Skript najde soubory podle `GODOT_CONFIG` (na předponě názvu nezáleží, `index.*` i `advent-calendar.*`
   jsou v pořádku), porovná je se sdíleným enginem, **smaže z hry její kopie** a přepíše `index.html`, aby
   načítal `../_engine/4.7.2/godot.*` a vlastní `.pck`. Výsledek commitni. Přepínač `--dry-run` jen ukáže, co by
   udělal. Skript jde pustit opakovaně.
6. **První hra, která to udělá, sdílený engine založí** (její engine se přesune do `games/_engine/4.7.2/`).
   Další hry se s ním porovnají. Pokud se `.wasm` liší, skript **nic nezmění** a napíše proč; ta hra pak
   zůstane samostatná (+40 MB). Rychlá kontrola, že máš stejný engine jako ostatní:
   `Get-FileHash games\<N>\*.wasm -Algorithm SHA256` musí dát stejný otisk u všech her.
7. **Nejde sdílet**, když hra potřebuje jiný engine: vlákna, GDExtension nebo vlastní export šablonu.
   Řekni to dřív, než ji začneš dělat; ta hra zůstane samostatná.
8. **Lokální zkouška** po sdílení: engine je teď o složku vedle, proto servíruj celou složku `games`
   (ne jen `games/<N>`): `python -m http.server 8000 --directory games` a otevři <http://localhost:8000/N/>.
   Zkontroluj i v kalendáři podle návodu níže.
9. **Změna verze Godotu** uprostřed: nepřepisuj sdílený engine. Novou verzi dáme vedle
   (`python tools/share_engine.py <N> --version <nová>`) a po jedné ji dostanou jen nové hry.

Stav: sdílený engine je zapnutý. Hra dne 1 ho založila (`games/_engine/4.7.2/`), takže **každou další hru
po exportu pošli přes `python tools/share_engine.py <N>`** a commitni výsledek. Když se tvůj `.wasm` od
sdíleného liší, skript to řekne a nic nezmění; pak se ozvi (nejspíš jde o jinou verzi nebo debug export).

## Jak hru vyzkoušet

Dnes je v každém `games/<N>/` **zástupná hra** (jen `index.html` s nápisem „Zástupná hra dne N“).
Tvůj export ji nahradí.

1. Naklonuj repozitář a vytvoř větev, např. `hra-7`.
2. Smaž obsah `games/7/` (zástup) a exportuj do něj z Godotu (viz výše).
3. Otevři `placeholders.json` a z pole `"games"` smaž číslo **7** (že už nejde o zástupnou hru).
4. Hru zkus samotnou: web export neběží z `file://`, potřebuje lokální server:

```bash
python -m http.server 8000 --directory games/7
```

   a otevři <http://localhost:8000/>.
5. Pak ji zkus v kalendáři podle README, kapitola „Lokální náhled“. Stručně:

```bash
git clone --depth 1 https://github.com/bremondr/grafit-games-web.git .web-cache
python tools/build.py --web .web-cache --out _site
python tools/check.py --site _site
python -m http.server 8080 --directory _site
```

6. Otevři <http://localhost:8080/calendar/2026/> (s odemčeným zámkem data jsou všechna okénka klikatelná).
7. Klikni na dvířka svého dne. Hra se načte v okně. Zkontroluj, že reaguje na klávesnici (bez dalšího
   kliknutí), že po zavření okna zmizí zvuk a že funguje i na užším okně. Zkus zadat heslo ze seznamu
   (obrázek dne je zatím jen zástupný, velké číslo), zkus i velká písmena a verzi bez diakritiky.

## Jak hru odevzdat

- Otevři pull request do `main` z větve `hra-<N>` (nebo `claude/<téma>`, když pracuješ s Claude).
  Do `main` ani `release` nepushuj přímo.
- Po sloučení do `main` se hra objeví na stagingu (<https://bremondr.github.io/adventni-kalendar/>), kde
  ji uvidí všichni z týmu. **Ostré nasazení (větev `release`) pouští Ondra**, ty nic nenasazuješ.
- Před odevzdáním musí projít `python tools/check.py --site _site` (zelené `OK`).
- **Hesla do pull requestu ani do repozitáře nepatří** (ani do popisu PR a commit zpráv).

## Co do repozitáře nepatří

- Hesla, slova, řešení šifer a nešifrované obrázky. Repozitář je **veřejný**.
- Soukromé poznámky a přístupové údaje.

Otázky směruj na Ondru.
