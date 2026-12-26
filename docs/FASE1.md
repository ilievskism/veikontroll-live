# Fase 1 – moduler, test og publisering

Fase 1 flytter den eksisterende appen til ES-moduler og Vite. `src/main.js` starter modulene i samme rekkefølge som i den tidligere HTML-filen. Datakilder, reservekilder, oppdateringsintervaller, lagringsnøkler og CapacitorHttp er bevart.

Kjøremodus flytter hovedkartets DOM-element inn i `#dMap`. Samme WebGL-kontekst og MapLibre-instans beholdes. Kjøremodus har egne fare-/GPS-lag; ved avslutning gjenopprettes kartutsnitt, bakgrunn, lagvalg og terreng. Ingen ekstra MapLibre-instans opprettes.

To bevisste rettelser følger eksisterende AGENTS/HANDOFF-regler: promille-/ruskontroll fjernes fra brukertips, og én felles bryter slår av kontrollvisning og kontrollvarsler. De øvrige trafikk- og værfunksjonene beholdes.

## Testdekning

13 scenarier kjøres både som Desktop Chrome og Pixel 7 i Chromium (26 tester):

- Faner, kategorier, escaping av kildetekst, deduplisering og planlagte veimeldinger.
- Region, distrikt, radius og gjenoppretting av innstillinger etter omlasting.
- Kamera, søk, livefilter og overgang til stillbilde når HLS feiler.
- Tillatte brukertips, lokal lagring, migrering av gamle ruskontrolltips og fire timers utløp.
- Kartlag, bakgrunn og 3D gjennom gjentatte skifter til/fra kjøremodus; én kartinstans.
- GPS-fart, fartsgrense, norsk opplesing, MET-varsel, demping og hurtigtips.
- Felles kontrollbryter, med fortsatt visning/opplesing av trafikkfarer.
- Kollektiv, fly, nedbørsradar og bomstasjoner.
- Manifest, ikoner, service worker og bibliotekfiler under Pages-understien.
- Politiloggen-speil ved direktefeil, inkludert distriktfilter.
- Feil i politi-/veikilder mens kamera og navigasjon fortsatt virker.
- Rask start/stopp av kjøremodus før kartet er lastet.
- CapacitorHttp-kontrakten med en falsk native-bro.

Alle eksterne nettverkskall avskjæres. Ukjente kall og ufangede JavaScript-feil feiler testen. Falske kartfliser rendres med den ekte, lokalt lagrede MapLibre-versjonen. Testene kjøres mot `dist/`, ikke mot utviklingsserveren. Testklokken er fast slik at datofilter ikke utløper med kalenderen.

## Avgrensninger og utrulling

Automatiserte tester erstatter ikke en fysisk kjøretur, iPhone/WebKit, ekte GPS, faktisk taleavspilling, låst skjerm, fungerende HLS-strøm eller leverandørenes tilgjengelighet. TestFlight/native-prosjektet endres ikke i Fase 1.

GitHub Actions publiserer bare fra `main`, etter bestått lint, bygg og Playwright. Selve produksjonsutlastingen kan først bekreftes etter at PR-en er slått sammen. CI på PR-en bekrefter Linux-bygg og nettlesertester uten å publisere en ny versjon.

Oppsettet følger [Vites Pages-veiledning](https://vite.dev/guide/static-deploy.html#github-pages) og [Playwrights CI-veiledning](https://playwright.dev/docs/ci).
