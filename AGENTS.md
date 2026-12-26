# AGENTS.md – regler for alle AI-assistenter (Codex, Claude, Gemini, Grok)

Les **docs/HANDOFF.md** før du gjør noe. Der står hva appen er, alle datakilder, lov- og App Store-krav og planen.

Kort versjon:
- Appens tekst er på norsk bokmål. Eier: Aleksander (ilievskism).
- Jobb på egen branch (`codex/…`, `claude/…`, `gemini/…`, `grok/…`) og lag pull request mot `main`.
- Skriv i `docs/TASKS.md` hva du tar, før du begynner.
- Små endringer. Test før push. `main` skal alltid fungere på https://ilievskism.github.io/veikontroll-live/.
- Aldri hemmeligheter i koden. Nøkler ligger bare i GitHub Secrets.
- Aldri ruskontroll i brukertips (Apple 1.4.4). Alt som varsler kontroller skal kunne slås av med én bryter.
- Appen brukes i bil: store knapper, lite tekst i kjøremodus, alt viktig leses opp.
- Commit som `ilievskism <ilievskism@users.noreply.github.com>`.
