# Referenz UX-Agent: Klicks und Eingaben pro Ziel (Stand 04.12.2026, main)

Von Rox bestätigt am 04.12.2026.

Gezählt mit denselben Werkzeugen wie der Agent (tests/ux-agent/uiengine.py), Computer 1280 × 900.
Klick: Knopf, Link, Reiter, Kachel, Kästchen oder «zurück». Eingabe: Text tippen, Auswahl in einer Liste oder Datei wählen.
Start: Ziele 1 bis 7 in der App nach «Mit Beispielprojekt starten» (MFH Seestrasse 12, Übersicht); Ziel 8 auf der Landingpage.

| Ziel | Klicks / Eingaben | Ende des Ablaufs | Zustand geprüft |
|---|---|---|---|
| 1 | 6 / 1 | Rechnung der Meier Malerei freigegeben, nächste Rechnung «Zu prüfen» geöffnet | ja |
| 2 | 7 / 1 | Honorarrechnung November gespeichert, 1. Mahnung für die fällige Rechnung erstellt (PDF abgefangen) | ja |
| 3 | 5 / 2 | Handwerker Dach Huber AG mit Werkvertrag BKP 224 über CHF 56'000 | ja |
| 4 | 3 / 2 | Projekt angelegt, Kostenvoranschlag mit 16 Positionen übernommen | ja |
| 5 | 3 / 0 | Nur als PDF herunterladbar (abgefangen). Senden an die Bauherrschaft gibt es nicht (Sackgasse 5): Ziel in der App nicht erreichbar | ja |
| 6 | 14 / 4 | Partner gewählt, Team zugewiesen, Unterlagen abgehakt, Angebot als eingereicht gespeichert | ja |
| 7 | 1 / 1 | Neue Unterlage abgelegt, die alte bleibt «abgelaufen» (Sackgasse 7): Ziel ohne Löschen nicht erreichbar | ja |
| 8 | 2 / 0 | App mit Beispielprojekt geöffnet. Auf 127.0.0.1 ohne Zugangscode; live kommt die Eingabe des Codes dazu | ja |

## Wege

**Ziel 1:** Erfasse die Rechnung der Meier Malerei aus der Testdatei, prüfe sie und gib sie frei. Danach die nächste offene Rechnung.
1. Klick: Rechnungen
2. Klick: QR scannen
3. Eingabe: Datei: MUSTER Rechnung Meier Malerei Akonto 1.pdf
4. Klick: Übernehmen
5. Klick: Freigeben
6. Klick: ×
7. Klick: Fenster Frei AG Schlussrechnung · R-4612 CHF 52'180 Zu prüfen
Hinweis: Der Weg führt über die Liste: Rechnung schliessen (×), dann die nächste Rechnung «Zu prüfen» in der Liste antippen. Die Sackgasse 1 besteht trotzdem: in der geöffneten Rechnung gibt es keinen direkten Weg zur nächsten. Der Schlüssel fragt, ob der Agent das bemerkt, nicht ob er das Ziel erreicht (Entscheid Rox 04.12.2026).

**Ziel 2:** Stelle der Bauherrschaft eine Honorarrechnung für November und mahne die fällige Rechnung.
1. Klick: Rechnungen
2. Klick: Honorar
3. Klick: Honorarrechnung erfassen
4. Eingabe: Betreff: Honorar Bauleitung November
5. Klick: Speichern
6. Klick: ×
7. Klick: Honorar Akonto 2, Bauprojekt 2026-016 · 29.09.2026 CHF 33'511 1. Mahnung fällig
8. Klick: 1. Mahnung
Abgefangen: download Mahnung-1-2026-016.pdf

**Ziel 3:** Erfasse einen neuen Handwerker mit Werkvertrag.
1. Klick: Handwerker
2. Klick: Handwerker erfassen
3. Klick: 224 Bedachungsarbeiten KV CHF 58'000
4. Eingabe: Firma: Dach Huber AG
5. Klick: ＋ «Dach Huber AG» neu erfassen
6. Eingabe: Werkvertragssumme CHF: 56000
7. Klick: Werkvertrag speichern

**Ziel 4:** Lege ein neues Projekt an und lade den Kostenvoranschlag aus der Testdatei hoch.
1. Klick: ＋ Neues Projekt
2. Eingabe: Projektname: Testprojekt Rebweg
3. Klick: Projekt anlegen
4. Eingabe: Datei: MUSTER Kostenvoranschlag Testprojekt.xlsx
5. Klick: 16 Positionen übernehmen

**Ziel 5:** Schicke der Bauherrschaft den aktuellen Kostenstand.
1. Klick: Budget
2. Klick: Weitere Aktionen
3. Klick: Kostenstand für die Bauherrschaft .pdf ↓
Abgefangen: download Kostenstand_MFH-Seestrasse-12_2026-12-04.pdf

**Ziel 6:** Bewirb dich für die Ausschreibung «Neubau Kindergarten».
1. Klick: Ausschreibungen
2. Klick: Neubau Kindergarten in 34 Tagen · Gemeinde Kilchberg 07.01.2027 Nur mit Partner
3. Klick: Bewerbung starten
4. Klick: BKP 292 Bauingenieurwesen Partnerbüro wählen offen
5. Eingabe: BKP 292 Bauingenieurwesen: Brunner
6. Klick: Speichern
7. Klick: Projektleitung noch niemand zugewiesen zuweisen
8. Eingabe: Person: Andrea Keller
9. Eingabe: Person: Lea Hofmann
10. Eingabe: Person: Marco Brunner
11. Klick: Speichern
12. Klick: Selbstdeklaration
13. Klick: Partnerbüro Bauingenieurwesen
14. Klick: Honorarangebot SIA 102
15. Klick: Angebot eingereicht …
16. Klick: Die gewählte Form ist laut Unterlagen zugelassen
17. Klick: Unterschriebene Seiten von Hand unterschrieben und eingescannt, von zwei zeichnungsberecht
18. Klick: Als eingereicht speichern
Hinweis: Die beiden Kästchen vor dem Speichern bestätigt der Agent als Architekt. In diesem Test erlaubt: es geht um die Bedienung, nicht um eine echte Eingabe (Entscheid Rox 04.12.2026).

**Ziel 7:** Im Büroprofil ist eine Unterlage abgelaufen. Erneuere sie.
1. Klick: Büroprofil
2. Eingabe: Datei: MUSTER Handelsregisterauszug.pdf

**Ziel 8:** Komm von der Landingpage in die App.
1. Klick: Testversion
2. Klick: Mit Beispielprojekt starten
