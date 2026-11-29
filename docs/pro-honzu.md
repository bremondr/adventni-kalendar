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

Pozor: slovo bude ve tvém buildu přítomné (hra ho přece ukazuje), takže ho s dost snahy najde i ten,
kdo build rozbalí. Jako loni to bereme jako přijatelné. Jestli chceš slovo trochu zamaskovat (třeba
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

## Technické zadání (Unity WebGL)

Hra je **Unity WebGL build**. Jako loni:

- Název buildu: **`Day_<číslo dne>`**, tedy `Day_1`, `Day_2`, ...
- Export dá složku `Build/` se čtyřmi soubory: `Day_N.loader.js`, `Day_N.framework.js.unityweb`,
  `Day_N.wasm.unityweb`, `Day_N.data.unityweb`, a dále `TemplateData/` a `index.html`.
- Výsledek patří do složky **`games/<číslo dne>/`** v repozitáři:

```text
games/7/
  index.html
  Build/Day_7.loader.js
  Build/Day_7.framework.js.unityweb
  Build/Day_7.wasm.unityweb
  Build/Day_7.data.unityweb
  TemplateData/...
```

- Kalendář hru načítá do okna s plátnem, které se roztáhne na šířku okna, takže se ve hře **nesmí
  spoléhat na pevné rozlišení**. Loňských 960×600 je dobrý odhad poměru; hra by měla fungovat i na
  užším okně a na dotyku.
- Velikost: loni měla každá hra kolem 18 MB. Jeden soubor v repozitáři nesmí přesáhnout 100 MB a celé
  repozitáře doporučujeme držet pod zhruba 1 GB, tak nepřidávej zbytečně těžké assety.
- Ovládání z klávesnice a myši, ideálně i dotyk.

## Jak hru vyzkoušet

Dnes je v každém `games/<N>/` **zástupná hra** (jen nápis „Zástupná hra dne N“). Tvůj build ji nahradí.

1. Naklonuj repozitář a vytvoř větev, např. `hra-7`.
2. Smaž obsah `games/7/` a nakopíruj tam svůj build.
3. Otevři `placeholders.json` a z pole `"games"` smaž číslo **7** (že už nejde o zástupnou hru).
4. Spusť náhled podle README, kapitola „Lokální náhled“. Stručně:

```bash
git clone --depth 1 https://github.com/bremondr/grafit-games-web.git .web-cache
python tools/build.py --web .web-cache --out _site
python tools/check.py --site _site
python -m http.server 8080 --directory _site
```

5. Otevři <http://localhost:8080/calendar/2026/> (s odemčeným zámkem data jsou všechna okénka klikatelná).
6. Klikni na dvířka svého dne. Hra se načte. Zkus zadat heslo ze seznamu (obrázek dne je zatím jen
   zástupný, velké číslo), zkus i velká písmena a verzi bez diakritiky.

## Jak hru odevzdat

- Otevři pull request do `main` z větve `hra-<N>` (nebo `claude/<téma>`, když pracuješ s Claude).
  Do `main` ani `release` nepushuj přímo.
- Po sloučení do `main` se hra objeví na stagingu (<https://bremondr.github.io/adventni-kalendar/>), kde
  ji uvidí všichni z týmu. **Ostré nasazení (větev `release`) pouští Ondra**, ty nic nenasazuješ.
- Před odevzdáním musí projít `python tools/check.py --site _site` (zelené `OK`).

## Co do repozitáře nepatří

- Hesla, slova, řešení šifer a nešifrované obrázky. Repozitář je **veřejný**.
- Soukromé poznámky a přístupové údaje.

Otázky směruj na Ondru.
