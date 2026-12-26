# Veikontroll som iPhone-app (TestFlight)

Appen er et tynt iPhone-skall (Capacitor) rundt nettsiden https://ilievskism.github.io/veikontroll-live/.
Alt som endres på nettsiden, kommer automatisk inn i appen – du trenger bare å bygge appen på nytt
når noe her i `native/` endres.

- Bundle ID: `no.ilievskism.veikontroll`
- Bygges av GitHub Actions på en Mac (`.github/workflows/ios-testflight.yml`) og lastes opp til TestFlight.
- Krever fire secrets i repoet: `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`, `APPLE_TEAM_ID`.
- Start bygging: Actions → «iOS TestFlight (Veikontroll)» → Run workflow.
