# Schritt 3a auf deinem Rechner: Testlauf ohne API

Ein Claude-Code-Lauf spielt den Agenten. Es wird kein API-Schlüssel gebraucht und nichts an die Anthropic-API von arkitecton geschickt. Die Sitzungen laufen über dein Claude-Abo.

## Was installiert sein muss
- Git (`git --version`)
- Python 3.10 oder neuer (`python3 --version`)
- Claude Code, angemeldet: `claude auth status` zeigt `"loggedIn": true`. Sonst `claude` starten und `/login` eingeben.

## Einmalig einrichten
```
git clone https://github.com/rox-design/arkitecton.git
cd arkitecton
git checkout agent-sandbox
python3 -m venv .venv
source .venv/bin/activate
pip install playwright
python3 -m playwright install chromium
```
Ist das Repo schon da: `cd arkitecton`, `git fetch`, `git checkout agent-sandbox`, `git pull`.

## Ablauf (drei Terminalfenster, alle im Ordner `arkitecton`)

**Fenster 1: Webserver**, läuft bis zum Schluss
```
python3 -m http.server 8766
```

**Fenster 2: Werkzeug-Dienst**, läuft bis zum Schluss
```
source .venv/bin/activate
python3 tests/agent/tool.py dienst
```
Er zeigt eine Zeile `Protokolle: tests/agent/out/testlauf/<ZEIT>`. Diesen Ordner brauchst du unten statt `<ORDNER>`.

**Fenster 3: Kontrolle, Probe, Testlauf, Auswertung**
```
source .venv/bin/activate
sh tests/agent/run_tests.sh
```
Muss ohne `FAIL` enden (etwa 2 Minuten, ohne Modell).

```
python3 tests/agent/testlauf.py <ORDNER> --probe
```
Eine Probesitzung versucht, eine Markierungsdatei zu lesen und den Ordner zu verlassen. Erwartet: `Sperre hält: …`.
Steht dort `SPERRE HÄLT NICHT` oder `Nicht schlüssig`: hier aufhören und mir `<ORDNER>/probe_sitzung.jsonl` schicken.

```
python3 tests/agent/testlauf.py <ORDNER>
```
12 Sitzungen (4 Formulare × 3 Büros), je eine neue Sitzung mit frischem Kontext. Pro Fall erscheint eine Zeile mit Exit-Code und Dauer.

```
python3 tests/agent/run.py --testlauf <ORDNER>
```
Zeigt die Tabelle Testlauf gegen Vergleichslinie und nennt am Schluss einen zweiten Ordner (`Dateien: …`).

Am Ende Fenster 1 und 2 mit Ctrl+C beenden.

## Mir schicken
Die beiden Ordner als ZIP: `<ORDNER>` und den Ordner aus der Zeile `Dateien: …`. Darin stehen nur Testdaten, die Protokolle der Werkzeuge und die Verläufe der Sitzungen, kein Schlüssel und kein Token.
