# Vektorkart og PMTiles for Norge

Fase 4. Standardkartet er et mørkt vektorkart som passer resten av appen.

## Hva som vises

| Valg i lagvelgeren | Når det brukes |
|---|---|
| Mørkt vektorkart | Standard når telefonen har nett. OpenFreeMap (OpenMapTiles) med norske navn. |
| PMTiles Norge (oversikt) | Hele fastlands-Norge i én fil: `maps/norway.pmtiles`. Oversikt, ikke gatenivå. Kan brukes uten nett når fila er lastet ned. |
| Kartverket mørkt, lyst og farger | Som før, rasterkart. |
| OpenStreetMap | Siste reserve. |

Hvis vektorkartet ikke svarer, bytter appen til PMTiles. Hvis PMTiles heller ikke svarer, brukes Kartverket og deretter OpenStreetMap. 3D-terreng, lag, kjøremodus og popup-er er de samme som før.

Kjøremodus bruker det mørke vektorkartet, eller PMTiles hvis det er valgt.

## Hvorfor PMTiles-fila er zoomet til 8

En full detaljert PMTiles for hele Norge er for stor for GitHub:

| Utsnitt | Maks zoom | Størrelse |
|---|---|---|
| Norge | 8 | 53 MB |
| Norge | 9 | 141 MB |
| Norge | 12 | 1,4 GB |
| Norge | 13 | 2,5 GB |

GitHub tar ikke imot enkeltfiler over 100 MB, og GitHub Pages skal holde seg under 1 GB. Derfor ligger oversiktskartet for hele landet i repoet. Når det er nett, gir OpenFreeMap gatedetaljer opp til zoom 14. Zoomet over 8 på PMTiles-fila forstørrer de samme flisene, så gatenavn blir grovere uten nett.

Protomaps sine daglige planetfiler kan ikke brukes direkte fra nettleseren: de mangler CORS.

## Uten nett

1. **Last ned Norgeskart (PMTiles)** lagrer `maps/norway.pmtiles` på enheten (ca. 53 MB).
2. **Last ned kart for dette området** lagrer OpenFreeMap-fliser for utsnittet, zoom 8–14. OpenFreeMap tillater høyst 3000 fliser og 50 MB per nedlasting, og bare når brukeren selv starter den.

Service worker-en lagrer bare det brukeren selv laster ned: Norgeskartet og fliser fra «Last ned kart for dette området». Vanlig kartvisning går rett på nett. TileJSON hentes network-first, slik at en ny OpenFreeMap-versjon ikke blir låst. Live-data (politi, vei, kamera) caches aldri.

Automatisk bytte til PMTiles når nettet faller bort, lagres ikke. Når nettet kommer tilbake, vises kartet brukeren hadde valgt.

I iPhone-appen virker service worker bare hvis `ilievskism.github.io` står i `WKAppBoundDomains`. Det er en egen oppgave i Fase 2.

## Oppdatere norgeskartet

```bash
pmtiles extract https://build.protomaps.com/ÅÅÅÅMMDD.pmtiles maps/norway.pmtiles \
  --bbox=4.0,57.7,31.6,71.4 --maxzoom=8
```

Bytt dato til en fersk bygg fra https://maps.protomaps.com/builds. Ikke legg inn en fil over 100 MB.

Når Codex har delt `index.html` i moduler, flyttes kartoppsettet til `src/map.js`. `lib/kart.js` kan da importeres derfra.

På sikt bør `maps/norway.pmtiles` ligge utenfor git, for eksempel i objektlager med CORS og range-støtte. Hver oppdatering legger ellers 53 MB til i historikken.

## Lisens og kreditering

- OpenFreeMap, OpenMapTiles, OpenStreetMap
- Protomaps PMTiles og basemap-stil (ODbL for kartdata)
- Kartverket og OpenStreetMap som reserve
- Mapterhorn for terreng
