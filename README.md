# Čiarky

Osobný zápisník klikov, zhybov, dipov a vlastných cvikov pre iPhone. Každá séria je jedna čiarka, na konci dňa sa všetko samo sčíta. Štatistiky za deň, týždeň, mesiac a rok.

Appka je obyčajná webová stránka bez serverovej časti. Dáta ostávajú len v telefóne (localStorage) a appka beží aj offline.

## Spustenie v počítači

```
node serve.mjs
```

Potom otvor http://127.0.0.1:4173. Testy výpočtov: `node --test`.

## Na iPhone

1. Priečinok `app/` nahraj na ľubovoľný statický hosting (napríklad Netlify Drop).
2. Adresu otvor v Safari, ťukni na Zdieľať a potom na Pridať na plochu.
3. Zapisuj z ikony na ploche. Záznamy zo Safari sa do nej neprenesú.

Po každej zmene súborov v `app/` zvýš `VERSION` v `app/sw.js`, inak si telefón nechá starú verziu.

## Záloha

Nastavenia → Uložiť zálohu. Obnova nič nemaže a nič nezdvojí, len pridá chýbajúce série.
