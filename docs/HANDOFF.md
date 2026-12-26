# Veikontroll Live – overlevering og felles plan for alle AI-assistenter

Dette dokumentet er felles grunnlag for **Claude, Codex (Astra), Gemini og Grok**, som jobber på samme kodebase.
Eier og den som bestemmer: **Aleksander (GitHub: ilievskism)**. Språk i appen: **norsk bokmål**.

Mål: Lag **den beste kart- og trafikkappen i Norge**. Den skal være bedre enn Safedrive, Safer Traffic,
Vegvesen trafikk og Politiets egne kanaler, og den skal være lovlig, trygg og gratis for familien.

---

## 1. Slik ser det ut nå (desember 2026)

| Hva | Hvor |
|---|---|
| Nettappen (live) | https://ilievskism.github.io/veikontroll-live/ |
| Kode | `index.html`: hele appen i én fil (HTML, CSS, JS). Kartoppsett ligger i `lib/kart.js` til Fase 1 deler fila |
| Kartmotor | MapLibre GL 4.7.1, lagt inn lokalt i `lib/`. Vektorkart via OpenFreeMap, Norgeskart i `maps/norway.pmtiles` |
| Live video | hls.js i `lib/`. iPhone spiller HLS uten hls.js |
| Speiling av Politiloggen | `.github/workflows/politi.yml` henter data hvert 5. minutt og legger den på branchen `data` (`politi.json`) |
| iPhone-app | `native/`: Capacitor 8-skall som åpner nettappen (`server.url`) |
| iPhone-bygging | `.github/workflows/ios-testflight.yml`: macOS-26, laster opp til TestFlight (bare intern testing) |
| Søsterapp | `ilievskism/lappen`: øvelseskjøring og teoriprøve, med samme oppsett |

### Funksjoner som er ferdige
- **Faner:** Kart, Politi, Vei, Kamera, Kontroll. Regionvalg, radius, «Min posisjon».
- **Kart:** 2D/3D (terreng fra Mapterhorn), mørkt vektorkart, PMTiles for Norge uten nett, Kartverket (mørkt, lyst, farger) og OSM som reserve, og egen lagvelger.
- **Lag:**
  - Politi (Politiloggen)
  - Trafikkmeldinger (DATEX)
  - Fjelloverganger (status leses ut av meldingene)
  - Webkamera, også live video
  - ATK punkt og strekning, kontrollplasser, bomstasjoner (NVDB)
  - Meldte kontroller (bare lokalt på telefonen)
  - MET-farevarsler, nedbørsradar (RainViewer)
  - Kollektiv live (Entur), fly live (adsb.fi med airplanes.live som reserve)
- **Kjøremodus:**
  - Fart og fartsgrense (Overpass)
  - Nærmeste fare foran deg, regnet ut fra kjøreretningen
  - Opplesing på norsk, skjermen holdes på, minikart
  - Varsel om stengt fjellovergang, kolonnekjøring og farevarsel der du er
- **I iPhone-appen:** `jfetch()` bruker CapacitorHttp, slik at data hentes direkte uten CORS-sperrer. I nettleseren brukes vanlig `fetch` og proxyer.

### Test
- Playwright med Chrome (swiftshader for WebGL) og falske data.
- Eksempel finnes i chat-historikken. Det er **ikke** lagt i repoet ennå, se Fase 1.

---

## 2. Datakilder (alle åpne)

| Kilde | Endepunkt | Lisens / regel |
|---|---|---|
| Politiloggen | `api.politiloggen.politiet.no/messagethreads` | Åpne data. Blokkert av CORS i nettleser, derfor speil |
| Vegvesen DATEX (meldinger, kamera) | `ogckart-sn1.atlas.vegvesen.no/wfs` (`datex_3_1:SituationSimple_v2`, `CctvSimple_v2`) | NLOD |
| Live video | `https://kamera.vegvesen.no/public/{CAMERA_ID}/manifest.m3u8` (når `VIDEO_SERVICE_LEVEL=1`) | NLOD |
| NVDB v4 | `nvdbapiles.atlas.vegvesen.no` – typer 162 (ATK), 823 (streknings-ATK), 44 (kontrollplass), 45 (bom) | NLOD |
| Kartverket kart/stedsnavn | `cache.kartverket.no` (WMTS), `ws.geonorge.no/stedsnavn` | CC BY 4.0 |
| Terreng | `tiles.mapterhorn.com/tilejson.json` (terrarium) | Krev kreditering |
| Entur kjøretøy | `api.entur.io/realtime/v2/vehicles/graphql` + header `ET-Client-Name` | NLOD. Ruter (Oslo) mangler i live-posisjoner |
| MET | `api.met.no` (locationforecast, metalerts 2.0) | CC BY 4.0, krever identifikasjon |
| Radar | `api.rainviewer.com/public/weather-maps.json` | Gratis-API, maks zoom 7 |
| Fly | `opendata.adsb.fi/api/v3/...` | **Bare personlig og ikke-kommersiell bruk** |
| Overpass | `overpass-api.de` | ODbL |

---

## 3. Regler for samarbeidet (gjelder alle AI-er)

1. **Én branch per assistent og oppgave:** `claude/…`, `codex/…`, `gemini/…`, `grok/…`.
   Lag pull request mot `main`. Aleksander godkjenner, eller Claude går gjennom den på hans vegne.
2. **Små PR-er**, én funksjon om gangen. Skriv i PR-en hva du testet, og hva du ikke fikk testet.
3. **Ikke ødelegg det som virker.** Kjør testene før push (se Fase 1). `main` skal alltid kunne lastes ut.
4. **Aldri hemmeligheter i koden.** Nøkler ligger bare i GitHub Secrets: `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`, `APPLE_TEAM_ID`.
5. **Commit som** `ilievskism <ilievskism@users.noreply.github.com>`. Skriv commit-meldingene på norsk.
6. **Si fra om konflikter:** Skriv i `docs/TASKS.md` hvem som jobber med hva, så to ikke endrer det samme.
7. **Skjermen og bilen:** Appen brukes mens man kjører. Store knapper, høy kontrast, minst mulig tekst i kjøremodus, alt viktig leses opp.
8. **Personvern:** Ingen sporing, ingen reklame-SDK-er. Posisjon brukes bare på telefonen, med mindre brukeren selv deler den.

---

## 4. Lov og App Store – må følges

- **Norsk lov:** Regjeringen sendte i 2025 på høring et forslag om å forby apper og utstyr som varsler politiets og Vegvesenets kontroller. Forslaget ble satt på vent etter rundt 20 000 høringssvar. I 2026 har regjeringen sagt at den fortsatt vurderer et forbud. **Sjekk status før noe deles med andre enn familien.**
  - Bygg det slik at **alt som varsler kontroller kan slås av med én bryter** (`FEATURE_CONTROLS`). Varsler om farer, dyr, ulykker og stengte veier skal fortsatt virke.
  - Fotobokser og streknings-ATK er offentlige data fra NVDB.
- **Apple 1.4.4:** Appen kan bare vise promillekontroller som politiet selv har publisert, og skal aldri oppmuntre til fyllekjøring eller høy fart.
  - **Aldri ruskontroll i brukertips.** Filtrer det bort.
- **adsb.fi:** Bare for privat, ikke-kommersiell bruk. Bytt kilde før eventuelt salg.

---

## 5. Hva konkurrentene gjør, og hvordan vi blir bedre

| Konkurrent | Styrke | Hvordan vi slår dem |
|---|---|---|
| Safedrive | Eget nettverk av brukere og kundesenter som sjekker varslene døgnet rundt. Sier de varsler over 98 % av kontrollene | Vi har ikke det mennesk-nettverket. Vinn på **alle offentlige data samlet**, live video, 3D, CarPlay og at appen er gratis. Delte farevarsler (fase 3) |
| Safer Traffic | Tusenvis av tips i måneden, abonnement | Gratis, åpne data, bedre kart og kjøremodus |
| Vegvesen trafikk | Offisielle data | Samme data, pluss politi, kollektiv, vær, radar, 3D og opplesing i én app |
| Politiet (Politiloggen) | Offisielle hendelser | Kart, avstand, filter og opplesing |

---

## 6. Plan – faser og hvem som eier hva

### Fase 1 – Fundament (eier: **Codex**)
- [ ] Del `index.html` i moduler med Vite (`src/map.js`, `src/data/*.js`, `src/drive.js`, `src/ui/*.js`). Bygg til `dist/` og last ut til GitHub Pages med Actions.
- [ ] Legg Playwright-testene i `tests/`, med falske data i `tests/fixtures/`. Kjør dem i CI ved hver PR.
- [ ] Legg inn TypeScript gradvis (JSDoc er nok i starten).
- [ ] Slå sammen kjøremodus-kartet og hovedkartet i én MapLibre-instans, for å spare batteri.

### Fase 2 – Native iPhone (eier: **Claude**)
- [ ] Varsler med låst skjerm: bakgrunnsposisjon (`UIBackgroundModes: location`) og lokale varsler. Lag en egen Capacitor-plugin i Swift.
- [ ] **CarPlay.** Krever at Apple gir tillatelse (CarPlay entitlement), og Aleksander må søke. Bruk mal for «Driving Task» eller «Navigation».
- [ ] Live Activity eller Dynamic Island med neste fare og avstand.
- [ ] Widget for hjemskjerm og låseskjerm: nærmeste fare og status på fjelloverganger.
- [ ] Siri / Snarveier: «Start kjøremodus».
- [ ] Android-versjon med Capacitor og GitHub Actions.

### Fase 3 – Data og deling (eier: **Gemini**)
- [ ] Liten backend for **delte brukertips** mellom familie og venner, for eksempel Cloudflare Workers + D1 eller Supabase.
  - Tipsene utløper av seg selv (2–4 timer), kan stemmes opp og ned, og **ruskontroll blokkeres**.
- [ ] Egen proxy-Worker med hurtiglager for kilder med CORS-sperrer, i stedet for åpne proxyer.
- [ ] Fartsgrense fra **NVDB type 105** i stedet for Overpass, som er mer presist i Norge.
- [ ] Vinterføre og stengte veier: NVDB vinterstengte strekninger, og føreforhold fra DATEX.
- [ ] Ruter-busser: posisjon regnet ut fra rutetabellen (GTFS fra Entur) der live-posisjon mangler.

### Fase 4 – Kart og navigasjon (eier: **Grok**, med Claude som reviewer)
- [ ] Vektorkart (Protomaps PMTiles for Norge eller OpenFreeMap) med egen mørk stil og norske navn. Kan lastes ned for bruk uten nett.
- [ ] Ruteplanlegging (Valhalla eller GraphHopper) med **farer langs ruten**: kontroller, ATK, fjelloverganger og farevarsler, og tid rundt dem.
- [ ] Sanntid fra **offisielle** kontoer på X (politidistriktene og Vegvesenets trafikksentraler) som ekstra kilde. Bare offentlige innlegg, og vis alltid kilden.
- [ ] UX: én-hånds kjøremodus, stor «Meld fare»-knapp, mørk og lys modus etter tid på døgnet.

### Fase 5 – Smarte funksjoner (alle)
- [ ] Oppsummering av Politiloggen: «3 hendelser på ruten din, ingen stenginger».
- [ ] Risikokart: hvor og når det oftest skjer ulykker. Bruk åpne ulykkesdata hvis de finnes (sjekk kilde og lisens).
- [ ] Lappen-integrasjon: Veikontroll-data i kjøretur-coachen.

---

## 7. Klar-til-bruk-tekster (lim inn hos hver AI)

**Til Codex (Astra):**
> Du jobber i repoet ilievskism/veikontroll-live. Les `AGENTS.md` og `docs/HANDOFF.md` først. Ta Fase 1. Del `index.html` i moduler med Vite, legg inn Playwright-tester med falske data, og sett opp CI og utlasting til GitHub Pages. Jobb på branchen `codex/fase1` og lag PR-er. Funksjonene skal virke likt som før.

**Til Gemini:**
> Du jobber i repoet ilievskism/veikontroll-live. Les `AGENTS.md` og `docs/HANDOFF.md` først. Ta Fase 3. Begynn med fartsgrense fra NVDB type 105, og en Cloudflare Worker-proxy med hurtiglager. Jobb på `gemini/fase3` og lag PR-er. Ingen hemmeligheter i koden.

**Til Grok:**
> Du jobber i repoet ilievskism/veikontroll-live. Les `AGENTS.md` og `docs/HANDOFF.md` først. Ta Fase 4. Begynn med vektorkart (PMTiles for Norge) med en mørk stil som passer appen, og en plan for ruteplanlegging med farer langs ruten. Jobb på `grok/fase4` og lag PR-er.

**Til Claude:**
> Fortsett på Veikontroll Live. Les `docs/HANDOFF.md` og `docs/TASKS.md`, gå gjennom åpne PR-er og ta Fase 2.
