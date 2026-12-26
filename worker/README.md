# Veikontroll Live – Cloudflare Worker-proxy

Egen proxy med hurtiglager (Cloudflare Edge Cache) som erstatter åpne tredjeparts-proxyer (`corsproxy.io`, `allorigins.win`) for kilder med CORS-sperrer eller krav om egne headere, og tilbyr et raskt, hurtiglagret endepunkt for fartsgrenser fra **NVDB type 105**.

## Endepunkter

| Endepunkt | Beskrivelse | Hurtiglager |
|---|---|---|
| `GET /health` | Helsesjekk og liste over tillatte verter | Ingen |
| `GET /api/fartsgrense?lat=59.9139&lon=10.7522` | Henter fartsgrense fra NVDB v4 (`vegnett/posisjon` + `vegobjekter/105`), avrundet til ~11 m rutenett | 24 timer (1 time hvis ingen grense funnet) |
| `GET /proxy?url=https://...` (også `/?url=...`) | Proxy mot godkjente norske datakilder, legger på påkrevde headere (`X-Client`, `User-Agent`, `ET-Client-Name`) | Avhengig av kilde (8 sek – 7 dager) |

## Sikkerhet

- **Ingen åpen proxy:** Bare eksplisitt godkjente HTTPS-verter i `src/config.js` er tillatt (Politiloggen, Vegvesen DATEX/NVDB, Geonorge, MET, RainViewer, Entur, adsb.fi/airplanes.live, Overpass).
- **CORS-begrensning:** Kun `https://ilievskism.github.io`, `capacitor://localhost` og lokal utvikling (`localhost`/`127.0.0.1`) får lese svar fra nettleser.
- **Ingen hemmeligheter i koden:** `wrangler.toml` inneholder verken konto-ID eller API-nøkler.

## Hurtiglagring per kilde

| Kilde | TTL |
|---|---|
| Politiloggen (`api.politiloggen.politiet.no`) | 45 sek |
| Vegvesen trafikkmeldinger (`SituationSimple_v2`) | 60 sek |
| Vegvesen webkamera (`CctvSimple_v2`) | 5 min |
| NVDB type 105 + `vegnett/posisjon` | 24 timer |
| NVDB ATK / kontrollplasser / bom (162, 823, 44, 45) | 6 timer |
| Kartverket stedsnavn (`ws.geonorge.no`) | 7 dager |
| MET farevarsler (`api.met.no`) | 5 min |
| RainViewer radar (`api.rainviewer.com`) | 3 min |
| Fly live (`adsb.fi`, `airplanes.live`) | 8 sek |
| Overpass (`overpass-api.de`) | 1 time |
| Entur sanntid (`api.entur.io`, POST) | Ingen (direkte) |

## Utlasting (for Aleksander)

1. Logg inn med Cloudflare Wrangler én gang (eller sett `CLOUDFLARE_API_TOKEN` i miljøet):
   ```bash
   cd worker
   npx wrangler login
   npx wrangler deploy
   ```
2. Kopier URL-en du får (f.eks. `https://veikontroll-proxy.<ditt-subdomene>.workers.dev`).
3. Lim den inn under **Innstillinger → Egen proxy-URL** i Veikontroll Live (eller sett den som standard i `DEFAULT_PROXY_URL` i `index.html`).

## Kjøre tester lokalt

```bash
cd worker
npm test
```
