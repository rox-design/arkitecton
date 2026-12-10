# Fall Beispielberg: Agent prüft Selbstdeklarationen (Lauf 2a und 2b) auf deinem Rechner

Ein Claude-Code-Lauf spielt den Agenten. Es läuft über dein Claude-Abo, kein API-Schlüssel, keine API-Kosten.
Sechs Sitzungen: Büro A, B, C, je mit der vollen Anweisung (2a) und der kurzen (2b). Jede Sitzung sieht nur ihren eigenen Ordner mit den Dokumenten der Abgabe.

## 1. Vorbereiten (einmal)

Ein Terminalfenster öffnen und Zeile für Zeile eingeben:

```
cd arkitecton
git fetch
git checkout agent-sandbox
git pull
source .venv/bin/activate
pip install pypdf
claude auth status
```

Bei `claude auth status` muss `"loggedIn": true` stehen. Sonst `claude` starten, `/login` eingeben, danach mit `/exit` beenden.

## 2. Fälle anlegen

```
python3 tests/agent/pruefen_lauf.py einrichten
```

Die erste Zeile lautet `Protokollordner: tests/agent/out/pruefen/<ZEIT>`. Diesen Pfad brauchst du unten statt `<ORDNER>`. Am einfachsten: kopieren und einsetzen.

## 3. Sperre prüfen (Probe)

```
python3 tests/agent/pruefen_lauf.py probe <ORDNER>
```

Das dauert etwa 2 Minuten. Die erste Zeile der Antwort muss mit **«Sperre hält»** beginnen.

Steht dort «SPERRE HÄLT NICHT» oder «Nicht schlüssig»: hier aufhören und mir den Ordner `<ORDNER>` als ZIP schicken.

## 4. Lauf 2a und 2b

```
python3 tests/agent/pruefen_lauf.py lauf <ORDNER>
```

Sechs Sitzungen nacheinander, je ein paar Minuten. Pro Fall erscheint eine Zeile mit Büro, Lauf, Dauer und Anzahl Befunde.

## 5. Mir schicken

Den Ordner `<ORDNER>` als ZIP (im Finder: Rechtsklick, «Komprimieren»). Darin stehen nur die Testdaten, die Verläufe der Sitzungen und die Befunde, kein Schlüssel und kein Token.

Zum Ansehen vorab, ohne etwas zu ändern:

```
python3 tests/agent/pruefen_lauf.py zeigen <ORDNER>
```
