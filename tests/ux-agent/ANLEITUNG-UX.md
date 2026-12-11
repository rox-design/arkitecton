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

## Testlauf ohne API (Schritt 3, in Runden, jede Runde erst nach Ja von Rox)
Runde 1: 8 Ziele × 1 Lauf, danach Auswertung und Halt. Runden 2 und 3 mit unverändertem Gerüst und Schlüssel.
Der Mac darf während des Laufs nicht schlafen: Dienst und Sitzungen laufen mit `caffeinate -i` (verhindert den Ruhezustand,
solange der Befehl läuft). Netzteil anschliessen, Deckel offen lassen.

**Fenster 1** (Ordner `arkitecton`): `python3 -m http.server 8766 --bind 127.0.0.1` (läuft weiter)
**Fenster 2** (Ordner `arkitecton`): `caffeinate -i python3 tests/ux-agent/ui.py dienst --runde 1` (läuft weiter; zeigt den Protokollordner, z.B. `tests/ux-agent/out/20261204-150000-runde1`)
**Fenster 3** (Ordner `arkitecton`): `caffeinate -i python3 tests/ux-agent/testlauf_ux.py <Protokollordner>` (8 Sitzungen nacheinander)
**Fenster 3:** `python3 tests/ux-agent/auswertung.py <Protokollordner>`
**Fenster 3:** `zip -r ~/Desktop/ux-runde1.zip <Protokollordner>` und die Datei schicken. Danach Fenster 2 mit Ctrl+C beenden.
Runde 2 und 3 gleich, mit `--runde 2` bzw. `--runde 3`.

## Kontrollrunde (Branch `kontrollrunde`, Entscheid Rox 08.12.2026)

App aus `behebung-2`, Gerüst aus `ux-agent`. Ziele 1, 2, 5, 7, 9 und 10, eine Runde, dann Auswertung und Halt. Weitere Runden nur nach Rox' Ja.

## Kontrollrunde 11.12.2026 (Branch `kontrollrunde`, App `vergabeantrag` 20261211b)

Neu seit dieser Runde: das Gerüst liest offene Menüs «···» (Entscheid Rox 11.12.2026). Ziele 1, 2, 5, 7, 9 und 10 wie geplant, dazu die Ziele 11 bis 13. Eine Runde, dann Auswertung und Halt.
**Fenster 1:** `python3 -m http.server 8766 --bind 127.0.0.1` (läuft weiter)
**Fenster 2:** `caffeinate -i python3 tests/ux-agent/ui.py dienst --runde 1 --ziele 1,2,5,7,9,10,11,12,13` (läuft weiter; zeigt den Protokollordner)
**Fenster 3:** `caffeinate -i python3 tests/ux-agent/testlauf_ux.py <Protokollordner>`, danach `python3 tests/ux-agent/auswertung.py <Protokollordner>`
