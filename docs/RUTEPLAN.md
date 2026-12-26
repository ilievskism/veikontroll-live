# Plan: ruteplanlegging med farer langs ruten

Fase 4, etter vektorkartet. Dette er arbeidsplanen, ikke ferdig kode.

Mål: Brukeren velger fra og til. Appen viser kjøreruten på kartet, og en liste over farer langs ruten med avstand og tid. Kontroller vises bare når bryteren for kontroller er på. Ruskontroll skal aldri inn i brukertips.

## 1. Ruteberegning

**Første versjon:** Valhalla hos FOSSGIS, `https://valhalla1.openstreetmap.de/route`.

- Ingen API-nøkkel.
- Send `X-Client-Id: veikontroll-live` og en identifiserende User-Agent.
- Kostnad `auto`. Språk `nb-NO` der det støttes.
- Offentlig demoserver med rimelig bruk. Ikke for tung trafikk. Når Gemini sin mellomtjeneste finnes, går kallene dit med hurtiglager.

**Reserve:** OSRM `https://router.project-osrm.org/route/v1/driving/`.

**Senere, egen drift:** Valhalla for Norge bak Gemini-proxyen, eller en liten tjeneste Aleksander godkjenner. GraphHopper krever nøkkel og skal ikke inn uten Secrets.

Inndata:
- Fra: GPS, kartsentrum eller søk i Kartverkets stedsnavn.
- Til: søk eller trykk på kartet.
- Valgfritt via-punkt.

Utdata som appen trenger:
- Linje som GeoJSON (`lon, lat`).
- Avstand og kjøretid.
- Manøvre til enkel opplesning senere. Første versjon trenger ikke full navigasjon.

Valhalla returnerer polyline med presisjon 6. Den må dekodes før den tegnes.

## 2. Tegning og kjøremodus

- Ny GeoJSON-kilde `route` og et linjelag over bakgrunnskartet, under fareprikkene.
- Tilpass kartutsnittet til ruten.
- I kjøremodus: vis ruten på minikartet og bruk ruten, ikke bare luftlinje og kjøreretning, til «neste fare».
- Én stor knapp: **Rute**. Store felt for fra og til. Lite tekst mens man kjører.

Filer nå: `index.html` og `lib/kart.js`. Etter Fase 1: `src/route.js` og `src/map.js`.

## 3. Farer langs ruten

Gjenbruk data appen allerede har. Ikke innfør nye kilder i første ruteversjon.

| Fare | Kilde i appen | Langs ruten når | Kontroller-bryter |
|---|---|---|---|
| Fotoboks (ATK punkt) | NVDB 162, `S.atk` | Punktet er nærmere enn 80 m fra ruten, og retningen stemmer når den finnes | Ja |
| Streknings-ATK | NVDB 823, `S.satk` | Linjen krysser eller ligger nærmere enn 80 m | Ja |
| Kontrollplass | NVDB 44, `S.kp` | Nærmere enn 120 m | Ja |
| Vegvesen-melding | DATEX, `S.sit` | Nærmere enn 150 m, og meldingen gjelder nå | Nei, unntatt meldinger som bare gjelder kontroll |
| Stengt vei, kø, ulykke, dyr, ras | DATEX-tekst | Samme som over | Nei |
| Fjellovergang | `S.passes` | Ruten går nærmere enn 2 km, og status er stengt, kolonne eller merknad | Nei |
| Politimelding | Politiloggen + geokoding | Nærmere enn 800 m. Stedet er omtrentlig, og det skal stå i teksten | Bare når meldingen gjelder kontroll |
| MET-farevarsel | `S.alerts` | Ruten går inn i varselområdet | Nei |
| Bomstasjon | NVDB 45, `S.bom` | Nærmere enn 80 m. Vis takst, ikke som fare | Nei |
| Brukertips | `S.tips` | Nærmere enn 80 m, yngre enn 4 timer | Ja. Tips som gjelder rus filtreres bort |

Algoritme:

1. Gjør ruten om til punkter med løpende kilometer.
2. For hvert farepunkt: finn nærmeste punkt på ruten. Godta treff under terskelen i tabellen.
3. For streknings-ATK og farevarsel: sjekk om geometrien krysser ruten.
4. Sorter treff etter kilometer langs ruten.
5. Regn tid dit fra rutens kjøretid, eller fra fartsgrense når Gemini har NVDB 105.
6. Vis listen under ruten: «Om 12 km · 9 min · Fotoboks E6 Hvam».
7. Les opp neste treff i kjøremodus, på samme måte som i dag.

Terskler kan justeres etter prøvekjøring. Første versjon skal heller vise litt for mye enn å miste en stengt fjellovergang.

## 4. Tid rundt farer

Første versjon viser farene på den raskeste ruten. Den velger ikke omvei av seg selv.

Neste steg, når første versjon virker:

- Hvis ruten krysser stengt vei eller stengt fjellovergang, be Valhalla om ny rute med det punktet som `exclude_locations` eller en liten unngå-sone.
- Vis begge rutene: raskest, og åpen vei.
- Kø og vegarbeid gir tidspåslag i listen, uten å tvinge omvei.

Omvei rundt fotobokser skal ikke bygges. Appen varsler, den hjelper ikke å unngå kontroll.

## 5. Brukerflate

Kartfanen:

- Knapp **Rute**.
- Fra / til, bytt retning, **Vis rute**.
- Sammendrag: kilometer, minutter, antall farer.
- Liste over farer i kjøreretning. Trykk på en rad for å fly kartet dit.
- Farer tegnes som i dag, og de som ligger på ruten får en tydelig ring.

Kjøremodus:

- Hvis en rute er aktiv, er «neste fare» neste treff langs ruten.
- Opplesning på norsk bokmål.
- Kontroller-bryteren gjelder også her.

## 6. Avhengigheter

| Hva | Hvem | Hvorfor det venter |
|---|---|---|
| Moduler og Playwright | Codex, fase 1 | Rutekoden bør inn i `src/route.js` når `index.html` er delt. Kan likevel startes i dagens fil. |
| Proxy med hurtiglager | Gemini, fase 3 | Offentlige demoservere tåler lite trafikk. Familien kan bruke dem først. |
| Fartsgrense NVDB 105 | Gemini, fase 3 | Bedre tid langs ruten enn Overpass. |
| Delte tips | Gemini, fase 3 | Samme filter: ingen ruskontroll, utløp etter 2–4 timer. |
| Bakgrunnsvarsel og CarPlay | Claude, fase 2 | Ruten kan senere vises der, etter at ruten virker i nettappen. |
| Bedre posisjon for politi | Allerede i appen | Geokoding er omtrentlig. Listen må si det. |

## 7. Rekkefølge

1. Rute fra–til med Valhalla, linje på kartet, reserve OSRM.
2. Farelisten langs ruten, med kontroller-bryteren.
3. Neste fare i kjøremodus følger ruten.
4. Ny rute når fjellovergang eller vei er stengt.
5. Flytt kallene til Gemini-proxyen når den finnes.

## 8. Det som ikke er med

- Varsler fra X. Det er en egen Fase 4-oppgave, og bare offentlige innlegg fra politiet og Vegvesenet, alltid med kilde.
- Egen rutetjeneste i denne omgang.
- Forslag om å kjøre utenom kontroller.
