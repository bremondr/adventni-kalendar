# Pracovní poznámky

Průběžné poznámky k adventnímu kalendáři 2026. Repozitář je veřejný, takže sem nepatří hesla ani řešení.

## Motivy týdnů

Každý adventní týden má svou tematiku, barvy a to, čím je „bedna“ ve hře. Týdny odpovídají motivům
`theme-1` až `theme-4` v `themes.js` a paletám v `calendar.css`.

1. **adventní týden:** podzimní tématika, mlha, oranžové barvy, padá listí atd.
2. **adventní týden:** přízemní mrazíky, očekávání zimy.
   Bedna = sklizeň? / obecná bedna.
3. **adventní týden:** je nasněženo, led je ještě křehký, propadá se.
   Bedny = koule na sněhuláka.
4. **týden:** už je fest Ladovská zima, za okny je, srdce jímá bílá zimní nostalgie, led leduje.
   Bedny = dárečky.

## Úkoly

- [ ] Ondra udělá moodboardy.
- [ ] Zařídit, aby bylo jasné, jakou postavu ovládáme.
- [ ] Přidat seznam her se screenshoty, které využijeme.

### Před startem 1. 12. 2026

- [ ] Vyzkoušet celý postup šifrování: zašifrovat jeden den přes `encrypt-image.ps1` a finále přes
      `encrypt-message.ps1`, odemknout v prohlížeči (včetně uložení `calendarFinalMessage-2026`).
- [ ] Zapnout zámek data: `ENFORCE_SERVER_DATE_LIMIT = true` v `calendar.js` (jinak neprojde `release`).
- [ ] Ostré nasazení: založit větev `release`, sloučit do ní `main` (ne naopak) a ověřit, že `release.yml`
      od půlnoci 1. 12. nasazuje den 1. Hry musí být v `release` před svým datem.
- [ ] Stránka `calendar/index.html` v `grafit-games-web` se 1. 12. v 00:00 (pražský čas) sama přesměruje
      na `2026/` (grafit-games-web, PR „mobil a automatické přesměrování“); stačí ověřit, že na `/calendar/2026/`
      už běží kalendář a ne teaser.
- [ ] 1. 12. v 18:00 Grafický večer (TH:A-1455, ggLab) – šifry a šifrovací hry.


## Barevná paleta

Používáme paletu sheltzy32: <https://lospec.com/palette-list/sheltzy32>
