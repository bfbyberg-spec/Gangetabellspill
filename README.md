# Gangetabellen

Et gangetabellspill i arkadestil med tidtaking og highscore. Det virker på PC og nettbrett,
også uten internett etter første besøk.

## Spille

- **PC:** Åpne adressen i Chrome eller Edge. Klikk på installer-ikonet i adressefeltet for å
  få spillet som egen app med eget ikon. Under spill skriver du bare svaret. Esc avbryter spillet.
- **Android-nettbrett:** Åpne adressen i Chrome, gå til menyen (⋮) og velg
  «Legg til på startsiden» eller «Installer app». Under spill bruker du talltastaturet på
  skjermen. Tilbake-knappen avbryter spillet.

Første gang legger du inn spillerne og velger en farge til hver. Spillere kan endres under
tannhjulet på startskjermen.

## Regler

- Velg hvilke gangetabeller som skal være med (0–10). Stykkene kommer i tilfeldig rekkefølge.
- **Begge veier** (av som standard): Når den er av, er 5 × 6 og 6 × 5 samme stykke, og alle
  tabeller gir 66 stykker. Når den er på, kommer begge, og alle tabeller gir 121.
- Svaret sendes med en gang det har like mange siffer som fasiten, uten Enter eller OK.
  For 9 × 1 holder ett siffer. For 10 × 10 vurderes svaret først etter tre siffer.
- En strek langs bunnen av skjermen viser hvor langt man har kommet.
- Klokken går fra første stykke til siste riktige svar. Feil svar gir ingen tidsstraff. Man
  prøver igjen til svaret er riktig, og antall feil vises til slutt.
- Hver kombinasjon av tabeller og «begge veier» har egne lister: **topp 10** for alle og **topp 5** per spiller.
  Samme spiller kan stå flere ganger. Ved lik tid vinner den med færrest feil.

## Data

Highscore og spillere lagres bare i nettleseren på enheten. Ingenting sendes noe sted.
Sletter du nettleserdata eller avinstallerer appen, forsvinner listene. Bruk derfor
**Innstillinger → Eksporter** innimellom for å ta sikkerhetskopi. Med **Importer** kan du
lese den inn igjen, eller flytte listene til en annen enhet.

## Utvikling

```
src/          kildekode (index.html, style.css, logic.js, app.js, sw.js)
fonts/        skrifttyper (SIL Open Font License, se LICENSE-filene)
build.mjs     bygger index.html og sw.js fra src/
index.html    ferdig bygget spill (det som publiseres)
test/         tester
```

- Bygg etter endringer: `node build.mjs`
- Enhetstester: `node --test test/*.test.js`
- Nettlesertest (valgfri, krever `pip install playwright`): `python test/e2e.py`
- Testmodus med bare 3 stykker: legg til `?debug=1` bak adressen.

Publiseres med GitHub Pages fra `main`-grenen, rotmappen.
