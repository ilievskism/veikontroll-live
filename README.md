# Veikontroll Live

Live oversikt over Politiloggen, Statens vegvesens trafikkmeldinger, webkamera, fotobokser (ATK) og kontrollplasser.

Åpen side: https://ilievskism.github.io/veikontroll-live/

Data: Politiet (Politiloggen), Statens vegvesen (DATEX/WFS og NVDB), Kartverket (stedsnavn). Åpne data under NLOD. Kart © Kartverket, reserve © OpenStreetMap.

## Utvikling og test

Bruk Node.js 24 (minimum 22.12) og npm. Appteksten er på norsk bokmål.

```sh
npm ci
npm run dev
```

Åpne adressen Vite skriver ut, med `/veikontroll-live/` til slutt. Produksjonsbygget lages og testes slik:

```sh
npm run lint
npm run build
npx playwright install chromium
npm test
```

På Linux kan nettleserens systembiblioteker installeres med `npx playwright install --with-deps chromium`. `npm run preview` serverer `dist/` på `http://127.0.0.1:4173/veikontroll-live/`. `npm run test:ui` åpner Playwright-grensesnittet.

Playwright tester produksjonsbygget i Chromium med skrivebords- og mobilvisning. Testene bruker ekte MapLibre/WebGL med SwiftShader. GPS, tale, kartfliser, videoavbrudd og alle eksterne datakilder erstattes av testdata. Ingen test er avhengig av live-tjenestene. Se [tests/fixtures](tests/fixtures) og [testbeskrivelsen](docs/FASE1.md).

## Kodestruktur

- `index.html`: HTML-skallet.
- `src/main.js`: eksplisitt oppstart av modulene.
- `src/map.js` og `src/map-live.js`: én MapLibre-instans, GeoJSON-grupper og live-symboler.
- `src/data/`: HTTP/Capacitor og moduler for hver datakilde.
- `src/drive.js`: kjøremodus, varsler, opplesing og flytting av kartet mellom visninger.
- `src/ui/`: navigasjon, innstillinger, kartlag, oppsummering og lokale tips.
- `src/state.js`, `src/constants.js`, `src/utils.js`, `src/types.js`: tilstand, konstanter, hjelpere og JSDoc-typer.
- `public/`: uendrede, lokalt lagrede MapLibre-/HLS-biblioteker, ikoner, manifest og service worker. Vite kopierer dem til `dist/`.

Moduler importerer funksjoner og delt tilstand eksplisitt. Noen data-/visningsmoduler har gjensidige avhengigheter fra den opprinnelige appen; hendelser og kartinitialisering bindes derfor i `init…()` fra `main.js`, etter at modulene er lastet. Unngå datakall under modulimport. JSDoc innfører domenetyper gradvis; full TypeScript-sjekking er ikke aktivert.

## Kontroller

Innstillingen **Vis og varsle kontroller** styrer kontrollfanen, kontrollmeldinger, ATK, kontrollplasser, brukertips og kontrollvarsler i kjøremodus samlet. Trafikkfarer, fjelloverganger, vær og bomstasjoner beholdes. Hele funksjonen kan låses av ved bygging med miljøvariabelen `VITE_FEATURE_CONTROLS=false` (`FEATURE_CONTROLS` i `src/config.js`).

Brukertips velges fra en fast liste uten promille-/ruskontroll. Eldre tips utenfor den tillatte listen fjernes fra lokal lagring. Politiets egne publiserte meldinger er en separat kilde.

## GitHub Pages

`.github/workflows/web.yml` kjører installasjon, lint, bygg og Playwright på hver PR mot `main` og ved push til `main`. Bare et bestått `main`-bygg får laste opp `dist/` og publisere med GitHub Pages. PR-er publiseres ikke. Rapport og spor lastes opp som Actions-artefakter ved feil.

Pages må bruke **Settings → Pages → Build and deployment → Source: GitHub Actions**, ikke «Deploy from a branch». Første nye publisering skjer når PR-en er slått sammen og arbeidsflyten er grønn. Nåværende publiserte nettsted beholdes frem til en ny publisering. Vite har `base: '/veikontroll-live/'`; dette bevarer nettadressen som Capacitor-skallet bruker.

Politiloggen-speilet på `data` og TestFlight-arbeidsflyten er uendret. Nettleserens service worker mellomlagrer fortsatt verken app eller live-data.
