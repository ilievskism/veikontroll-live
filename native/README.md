# Veikontroll som iPhone-app (TestFlight)

Appen er et tynt iPhone-skall (Capacitor) rundt nettsiden https://ilievskism.github.io/veikontroll-live/.
Alt som endres på nettsiden, kommer automatisk inn i appen – du trenger bare å bygge appen på nytt
når noe her i `native/` endres.

- Bundle ID: `no.ilievskism.veikontroll`
- Bygges av GitHub Actions på en Mac (`.github/workflows/ios-testflight.yml`) og lastes opp til TestFlight.
- Krever fire secrets i repoet: `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`, `APPLE_TEAM_ID`.
- Start bygging: Actions → «iOS TestFlight (Veikontroll)» → Run workflow.

## Varsler med låst skjerm (plugin `veikontroll-bakgrunn`)

Egen Capacitor-plugin i Swift: `plugins/veikontroll-bakgrunn/`. Den hentes inn med `npm install` (`file:`-avhengighet),
og `npx cap sync ios` legger den inn i Xcode-prosjektet (SPM). Ingenting må gjøres for hånd i Xcode.

Slik virker det:
1. Når kjøremodus startes i appen, kaller nettappen `Bakgrunnsvarsel.start()`. iPhone spør én gang om lov til varsler.
2. Hvert 20. sekund, og når appen går i bakgrunnen, sender nettappen farene innen 80 km med `oppdater()`.
   Lista er den samme som kjøremodus bruker (`hazards()`), så bryteren for kontroller og filteret for ruskontroll gjelder også her.
3. Pluginen følger GPS-en med `CLLocationManager` (også med låst skjerm, blå pil i statuslinjen).
   Når en fare foran deg er nær nok, kommer det et lokalt varsel, og det leses opp på norsk.
   Reglene er de samme som i kjøremodus: innen 55° av kjøreretningen, og hver fare varsles bare én gang per 30 minutter.
4. Mens appen er åpen på skjermen, varsler nettappen selv som før. Pluginen er da stille.
5. `stopp()` når kjøremodus avsluttes. Da stopper GPS-en i bakgrunnen.

Info.plist (settes i `ci/patch-ios.sh`): `UIBackgroundModes` = `location` og `audio` (opplesning med låst skjerm),
og tekstene for posisjon. Appen trenger bare «Ved bruk av appen». Bakgrunnsposisjonen starter mens appen er åpen.

Begrensning: Med låst skjerm hentes ikke nye data. Farene er de som var lastet da skjermen ble låst.

Bryter: Innstillinger → «Varsle om farer med låst skjerm». Den vises bare i iPhone-appen.

`.github/workflows/ios-bygg.yml` bygger appen for simulator ved hver PR som endrer `native/`.
