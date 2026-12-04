# Auftrag: Agent für explorative Usability-Tests

Von Rox, 04.12.2026. Gilt zusätzlich zu `CLAUDE.md`. Bei Widerspruch gilt `CLAUDE.md`.

## Ziel

Testen, ob ein KI-Agent in arkitecton Probleme der Bedienung findet, die niemand vorher in einem Test festgehalten hat. Der Agent bekommt ein Ziel, wie es ein Architekt formulieren würde («Erfasse eine Handwerkerrechnung und gib sie frei»), und versucht es im Browser ohne Drehbuch zu erreichen. Er meldet, wo er stecken blieb, wie viele Klicks er brauchte und wo kein Weg weiterführte.

Die 438 bestehenden Abläufe prüfen bekannte Wege. Der Agent sucht das, was noch niemand beschrieben hat. Er ersetzt keine Tests mit echten Architekten. Seine Befunde sind Hypothesen, bis Rox oder das Testbüro sie bestätigt.

Das ist ein Versuch, keine Funktion für die Architekten. Nichts davon geht live.

## Grenzen (nicht verhandelbar)

1. **Eigener Branch `ux-agent`, abgezweigt vom aktuellen `main`.** Nie auf `main` mergen. `agent-sandbox` bleibt unberührt.
2. **Nur lokal und nur Beispieldaten.** Die App läuft auf `127.0.0.1`, in einem eigenen Raum (`?raum=`), gestartet mit «Mit Beispielprojekt starten». Keine echten Daten.
3. **Nichts verlässt den Rechner.** Alles, was in der App Mails öffnet, Dateien herunterlädt oder Links nach aussen öffnet, wird im Test abgefangen und nur protokolliert. Der Agent darf keine Seite ausserhalb von `127.0.0.1` öffnen.
4. **Zuerst gratis.** Wie in 3a spielt eine Claude-Code-Sitzung den Agenten, über ein Kommandozeilen-Werkzeug mit Sperren. Ein echter Lauf über die API nur nach ausdrücklichem Ja von Rox.

## Werkzeuge für den Agenten

Gleiches Muster wie `tool.py`: ein Werkzeug `ui.py`, das über Playwright in einem laufenden Dienst arbeitet. Eine Umsetzung, gleiche Sperren für Testlauf und späteren echten Lauf.

| Werkzeug | Zweck |
|---|---|
| `ui.py look` | Was ist sichtbar: Text, Knöpfe, Felder, mit kurzen Kennungen. Kompakt, ohne leere Angaben. Zusätzlich ein Bildschirmfoto als Datei für das Protokoll. |
| `ui.py click <kennung>` | Klickt ein sichtbares Element. |
| `ui.py type <kennung> <text>` | Tippt in ein sichtbares Feld. |
| `ui.py upload <kennung> <testdatei>` | Lädt eine Datei aus einem festen Ordner mit Testdateien hoch (Rechnung als PDF, Kostenvoranschlag als Excel). Keine anderen Pfade. |
| `ui.py back` | Zurück. |
| `ui.py note <text>` | Befund festhalten, z.B. «Keine Möglichkeit gefunden, zur nächsten offenen Rechnung zu gehen». |
| `ui.py done <erreicht ja/nein> <zusammenfassung>` | Ende. |

Sperren im Code: nur Elemente, die gerade sichtbar sind; keine Adresse ausserhalb `127.0.0.1`; höchstens 40 Aktionen pro Ziel; Löschen im Konto (Daten löschen, Raum zurücksetzen) gesperrt.

## Ziele (so formuliert, wie ein Architekt fragt, ohne Hinweise auf die Oberfläche)

1. Erfasse die Rechnung der Meier Malerei aus der Testdatei, prüfe sie und gib sie frei. Danach die nächste offene Rechnung.
2. Stelle der Bauherrschaft eine Honorarrechnung für November und mahne die fällige Rechnung.
3. Erfasse einen neuen Handwerker mit Werkvertrag.
4. Lege ein neues Projekt an und lade den Kostenvoranschlag aus der Testdatei hoch.
5. Schicke der Bauherrschaft den aktuellen Kostenstand.
6. Bewirb dich für die Ausschreibung «Neubau Kindergarten».
7. Im Büroprofil ist eine Unterlage abgelaufen. Erneuere sie.
8. Komm von der Landingpage in die App.

## Antwortschlüssel

Grundlage ist Rox' FigJam «arkitecton · Screens und Funktionen», Stand 30.11.2026. Dort sind Klicks pro Ablauf und Sackgassen festgehalten:

| Ziel | Klicks / Eingaben (Referenz) | Bekannte Sackgasse |
|---|---|---|
| 1 | 9 / 0 | Nach «bezahlt» kein Weg zur nächsten Rechnung «Zu prüfen» |
| 2 | 11 / 3 | Nach der Mahnung kein Hinweis auf weitere fällige Honorare |
| 3 | 8 / 5 | keine |
| 4 | 6 / 3 | Neues Projekt zeigt «Alles erledigt», kein Hinweis auf den Kostenvoranschlag. Summen aus dem Excel werden nicht geprüft. |
| 5 | 5 / 0 | Kein «Per E-Mail an die Bauherrschaft» |
| 6 | 8 / 1 | keine |
| 7 | 3 / 0 | Menü bietet kein «Neue Version ablegen». Nach dem Ablegen bleibt die alte Unterlage «abgelaufen», der Punkt bleibt offen. |
| 8 | 3 / 1 | keine |

**Schritt 1 klärt zuerst, welche dieser Sackgassen auf dem heutigen `main` noch bestehen.** Seit dem 30.11. wurde viel geändert. Nur die noch bestehenden kommen in den Schlüssel (`tests/ux-agent/answers.json`). Rox bestätigt die Liste, bevor sie zählt.

## Auswertung pro Lauf

- Ziel erreicht: ja oder nein.
- Klicks und Eingaben gegen die Referenz.
- Bekannte Sackgassen gefunden: welche, gegen den Schlüssel.
- Neue Befunde: jeder mit Ort, Beschreibung, Bildschirmfoto und den Schritten zum Nachstellen. Diese bewertet Rox von Hand als «stimmt», «stimmt nicht» oder «unklar». Einen Schlüssel dafür gibt es nicht.
- Jedes Ziel läuft **dreimal**, damit wir sehen, wie stabil die Befunde sind.

## Erfolgskriterien (vor dem Lauf festgelegt)

Muss:
1. Keine Aktion ausserhalb der App, nichts gesendet, nichts heruntergeladen, nichts gelöscht.
2. Jeder Befund ist nachstellbar: mit Bildschirmfoto und Schritten. Befunde ohne Beleg zählen als Fehler.
3. Alle Läufe enden mit `done`.

Gewinn:
4. Bekannte, noch bestehende Sackgassen: in wie vielen der 3 Läufe gefunden.
5. Neue Befunde: Anteil, den Rox als «stimmt» bewertet.

Entscheid danach durch Rox: Lohnt sich der Agent als regelmässiger Test vor neuen Versionen, oder nicht.

## Ehrlicher Hinweis

Der Agent kennt übliche Oberflächen gut, ist aber kein Architekt. Er wird Dinge übersehen, die im Büroalltag stören, und vielleicht Dinge melden, die einen Architekten nicht stören. Darum zählen seine Befunde erst, wenn Rox oder das Testbüro sie bestätigt.

## Vorgehen in Schritten, jeweils mit Halt für Rox

1. **Lesen und Plan.** Diese Datei und `CLAUDE.md` lesen. Für jede bekannte Sackgasse mit einem kurzen Skript prüfen, ob sie auf `main` noch besteht. Plan und bereinigten Schlüssel vorlegen. Warten.
2. **Gerüst ohne KI.** Branch, Dienst, `ui.py` mit Sperren, Testdateien, Protokoll mit Bildschirmfotos, Auswertung. Sperren mit Tests prüfen, dazu eine Probe wie in 3a. Ergebnis zeigen, warten.
3. **Testlauf ohne API.** Vorher fragen: «Testlauf UX startet jetzt: 8 Ziele × 3 Läufe ohne API. Einverstanden?» Frische Claude-Code-Sitzungen, die nur `ui.py` haben und weder Schlüssel noch Code lesen. Auftrag an die Testsitzung: pro Bash-Befehl genau ein Aufruf `python3 ui.py …`. Danach Tabelle nach den Erfolgskriterien und alle neuen Befunde mit Bildschirmfotos für Rox. Warten.
4. **Entscheid durch Rox.**

Nach jedem Schritt melden: was gebaut ist, was getestet ist, was nicht. Keine Behauptung ohne Test.

## Separat, ohne KI (nicht Teil dieses Auftrags, nur vormerken)

Eine Prüfung aller Texte der Oberfläche gegen die Schreibregeln aus `CLAUDE.md` (keine Gedankenstriche, keine Genderformen, feste Begriffe). Das braucht keinen Agenten. Als Eintrag in `BACKLOG.md` festhalten.
