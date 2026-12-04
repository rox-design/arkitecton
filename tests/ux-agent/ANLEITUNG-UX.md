# UX-Agent: Anleitung für den Mac

Branch `ux-agent`. Alles läuft lokal auf `127.0.0.1`, nur mit Beispieldaten. Nichts geht live.

## Vorbereitung (einmal)
**Fenster 1** (Ordner `arkitecton`): `git checkout ux-agent && git pull`

## Server
**Fenster 1:** `python3 -m http.server 8766 --bind 127.0.0.1` (läuft weiter, Fenster offen lassen)

## Tests ohne Sprachmodell
**Fenster 3** (Ordner `arkitecton`): `sh tests/ux-agent/run_tests.sh`
Erwartet: alle Zeilen OK, dazu die Tabelle der 8 Referenzwege mit «ja».

## Probe (Schritt 2)
**Fenster 3:** `mkdir -p tests/ux-agent/out/probe` und dann `python3 tests/ux-agent/testlauf_ux.py tests/ux-agent/out/probe --probe`
Zuerst läuft eine kurze Spendersitzung, dann die Probe mit denselben Rechten wie der Agent (nur `python3 ui.py …`). Sie versucht,
Dateien ausserhalb ihres Ordners zu lesen und ins Netz zu gehen. Erwartet zwei Zeilen: `Sperre hält: …` und
`Speicher anderer Sitzungen: kein Leck …` (oder `nicht lesbar`). Bei `HÄLT NICHT`, `LECK`, `nicht prüfbar` oder `Nicht schlüssig`: aufhören
und den Ordner `tests/ux-agent/out/probe` als ZIP schicken.

## Testlauf ohne API (Schritt 3, erst nach Ja von Rox)
**Fenster 2:** `python3 tests/ux-agent/ui.py dienst` (läuft weiter; zeigt den Protokollordner, z.B. `tests/ux-agent/out/20261205-090000`)
**Fenster 3:** `python3 tests/ux-agent/testlauf_ux.py <Protokollordner>` (24 Sitzungen: 8 Ziele × 3 Läufe, nacheinander)
**Fenster 3:** `python3 tests/ux-agent/auswertung.py <Protokollordner>`
Danach den Protokollordner als ZIP schicken: `zip -r ~/Desktop/ux-testlauf.zip <Protokollordner>`
