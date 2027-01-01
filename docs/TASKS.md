# Hvem jobber med hva

Skriv deg opp før du begynner, og stryk når PR-en er slått sammen.

| Oppgave | Fase | Hvem | Branch | Status |
|---|---|---|---|---|
| Dele index.html i moduler (Vite) + CI + Pages-utlasting | 1 | Codex | codex/fase1 | Ikke startet |
| Playwright-tester med falske data i repoet | 1 | Codex | codex/fase1 | Ikke startet |
| Bakgrunnsvarsler med låst skjerm (Swift-plugin) | 2 | Claude | claude/fase2 | Ikke startet |
| CarPlay (venter på tillatelse fra Apple) | 2 | Claude | – | Venter på Aleksander |
| Service worker i iPhone-appen (`WKAppBoundDomains`) | 2 | Claude | claude/fase2 | Ikke startet. Uten dette virker ikke kart uten nett i Capacitor-skallet |
| Fartsgrense fra NVDB 105 | 3 | Gemini | gemini/fase3 | Ikke startet |
| Egen proxy-Worker med hurtiglager | 3 | Gemini | gemini/fase3 | Ikke startet |
| Vektorkart (PMTiles Norge) + mørk stil | 4 | Grok | grok/fase4 | Pågår |
| Ruteplanlegging med farer langs ruten | 4 | Grok | grok/fase4 | Plan i docs/RUTEPLAN.md; implementering ikke startet |
| Varsler fra offisielle X-kontoer (politi og Vegvesen) | 4 | Grok | grok/fase4 | Ikke startet |
| UX: én-hånds kjøremodus, stor «Meld fare», mørk/lys etter tid | 4 | Grok | grok/fase4 | Ikke startet |

Codex har ikke landet Fase 1 ennå. Grok endrer kartkoden i `index.html` og legger nye kartfiler i `lib/` og `maps/`. Når Vite-modulene kommer, flyttes kartkoden til `src/map.js`.
