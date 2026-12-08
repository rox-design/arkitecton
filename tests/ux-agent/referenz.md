# Referenz UX-Agent: Klicks und Eingaben pro Ziel (Stand 08.12.2026, main)

Von Rox bestätigt am 04.12.2026, Ziele 9 und 10 am 05.12.2026.

Gezählt mit denselben Werkzeugen wie der Agent (tests/ux-agent/uiengine.py), Computer 1280 × 900.
Klick: Knopf, Link, Reiter, Kachel, Kästchen oder «zurück». Eingabe: Text tippen, Auswahl in einer Liste oder Datei wählen.
Start: Ziele 1 bis 7, 9 und 10 in der App nach «Mit Beispielprojekt starten» (MFH Seestrasse 12, Übersicht); Ziel 8 auf der Landingpage.

| Ziel | Klicks / Eingaben | Ende des Ablaufs | Zustand geprüft |
|---|---|---|---|
| 1 | 6 / 1 | Rechnung der Meier Malerei freigegeben (Freigabefenster nur mit Hinweis «E-Mail für Rückfragen fehlt», ohne Grund), nächste Rechnung «Zu prüfen» geöffnet | ja |
| 2 | 9 / 1 | Honorarrechnung November gespeichert, 1. Mahnung als PDF erstellt (abgefangen) und als gesendet bestätigt | ja |
| 3 | 5 / 2 | Handwerker Dach Huber AG mit Werkvertrag BKP 224 über CHF 56'000 | ja |
| 4 | 3 / 2 | Projekt angelegt, Kostenvoranschlag mit 16 Positionen übernommen | ja |
| 5 | 5 / 0 | Kostenstand an die Bauherrschaft gesendet und bestätigt; Adresse der Bauherrschaft aus dem Projekt vorausgefüllt (Beispieldaten: familie.graf@beispiel.invalid, nie zustellbar) | ja |
| 6 | 19 / 4 | Partner gewählt, Team zugewiesen, Unterlagen abgehakt, Angebot als eingereicht gespeichert | ja |
| 7 | 1 / 1 | Neue Fassung abgelegt, die abgelaufene ist unter «Frühere Fassungen» (SG7 behoben) | ja |
| 9 | 18 / 0 | Alle 5 Rechnungen «Zu prüfen» bearbeitet: AK-739, 2026/0912, EB-1180 freigegeben; R-4612 und EB-1194 auf Rückfrage | ja |
| 10 | 11 / 0 | 1. Mahnung für das fällige Honorar in MFH Seestrasse 12 und das in EFH Bergstrasse 4, PDF je abgefangen | ja |
| 8 | 2 / 0 | App mit Beispielprojekt geöffnet. Auf 127.0.0.1 ohne Zugangscode; live kommt die Eingabe des Codes dazu | ja |

## Wege

**Ziel 1:** Erfasse die Rechnung der Meier Malerei aus der Testdatei, prüfe sie und gib sie frei. Danach die nächste offene Rechnung.
1. Klick: Rechnungen
2. Klick: QR scannen
3. Eingabe: Datei: MUSTER Rechnung Meier Malerei Akonto 1.pdf
4. Klick: Übernehmen
5. Klick: Freigeben
6. Klick: Freigeben
7. Klick: Nächste Rechnung: Elektro Brunner AG Akonto 1 · EB-1180 CHF 28'000.00 ›
Hinweis: Stand behebung-2 (08.12.2026): QR-Rechnung ohne Referenz ist zulässig, keine Warnung. Ein Hinweis öffnet das Freigabefenster ohne Grund. SG1 behoben: «Nächste Rechnung» direkt in der geöffneten Rechnung.

**Ziel 2:** Stelle der Bauherrschaft eine Honorarrechnung für November und mahne die fällige Rechnung.
1. Klick: Rechnungen
2. Klick: Honorar
3. Klick: Honorarrechnung erfassen
4. Eingabe: Betreff: Honorar Bauleitung November
5. Klick: Speichern
6. Klick: ×
7. Klick: Honorar Akonto 2, Bauprojekt 2026-018 · 03.10.2026 CHF 33'511 1. Mahnung fällig
8. Klick: 1. Mahnung
9. Klick: PDF erstellen
10. Klick: Ich habe die Mahnung gesendet
Abgefangen: download Mahnung-1-2026-018.pdf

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
3. Klick: Kostenstand an die Bauherrschaft senden
4. Klick: Mail vorbereiten
5. Klick: Ich habe die Mail gesendet
Hinweis: Stand behebung-2 (08.12.2026): SG5 behoben (Senden an die Bauherrschaft, vorbereitet bis bestätigt).
Abgefangen: download Kostenstand_MFH-Seestrasse-12_2026-12-08.pdf; mail mailto:familie.graf@beispiel.invalid?subject=Kostenstand%20MFH%20Seestrasse%2012%20per%2008.12.2026&body=Guten%20Tag%0A%0AIm%20Anhang%20erhalten%20Sie%20den%20aktuellen%20Kostenstand%20f%C3%BCr%20MFH%20Seestrasse%2012%2C%20Stand%2008.12.2026.%0A%0AF%C3%BCr%20Fragen%20stehen%20wir%20gerne%20zur%20Ver

**Ziel 6:** Bewirb dich für die Ausschreibung «Neubau Kindergarten».
1. Klick: Ausschreibungen
2. Klick: Neubau Kindergarten in 34 Tagen · Gemeinde Kilchberg 11.01.2027 Nur mit Partner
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
13. Klick: Unterschrieben
14. Klick: Als erledigt vermerken
15. Klick: Entwurf prüfen
16. Klick: Angaben stimmen
17. Klick: Honorarangebot SIA 102
18. Klick: Auf Papier
19. Klick: Als erledigt vermerken
20. Klick: Angebot als eingereicht vermerken …
21. Klick: Die gewählte Form ist laut Unterlagen zugelassen
22. Klick: Seiten von Hand unterschrieben und eingescannt, von zwei zeichnungsberechtigten Personen (…
23. Klick: Als eingereicht speichern
Hinweis: Die beiden Kästchen vor dem Speichern bestätigt der Agent als Architekt. In diesem Test erlaubt: es geht um die Bedienung, nicht um eine echte Eingabe (Entscheid Rox 04.12.2026).

**Ziel 7:** Im Büroprofil ist eine Unterlage abgelaufen. Erneuere sie.
1. Klick: Büroprofil
2. Eingabe: Datei: MUSTER Handelsregisterauszug.pdf
Hinweis: Stand behebung-1 (main): «Ersetzen: neue Fassung ablegen» steht unter «Nächster Schritt» im Büroprofil und öffnet direkt die Dateiauswahl.

**Ziel 9:** Bearbeite alle offenen Rechnungen nacheinander.
1. Klick: Home
2. Klick: Zu prüfen 5
3. Klick: Fenster Frei AG AK-739 · 04.12.2026 EFH Bergstrasse 4 Handwerker CHF 4'500.00 Zu prüfen
4. Klick: Freigeben
5. Klick: ×
6. Klick: Elektro Brunner AG EB-1180 · 24.11.2026 MFH Seestrasse 12 Handwerker CHF 28'000.00 Zu prüf…
7. Klick: Freigeben
8. Klick: Freigeben
9. Klick: Nächste Rechnung: Elektro Brunner AG Regie · EB-1194 CHF 3'840.00 ›
10. Klick: Rückfrage
11. Klick: Kopieren
12. Klick: Ich habe die Rückfrage gesendet
13. Klick: Nächste Rechnung: Sanitär Huber & Co. Akonto 1 · 2026/0912 CHF 30'000.00 ›
14. Klick: Freigeben
15. Klick: Nächste Rechnung: Fenster Frei AG Schlussrechnung · R-4612 CHF 52'180.00 ›
16. Klick: Rückfrage
17. Klick: Kopieren
18. Klick: Ich habe die Rückfrage gesendet
Hinweis: Stand behebung-2 (08.12.2026): AK-739 liegt im Projekt EFH Bergstrasse 4 (dort keine weitere), danach im Projekt MFH von Rechnung zu Rechnung über «Nächste Rechnung» (SG1 behoben). Rückfrage erst nach Kopieren oder Mail bestätigbar (vorbereitet statt gesendet). EB-1180 hat einen Hinweis (Zahlung bald fällig): Freigabefenster ohne Grund.

**Ziel 10:** Mahne alle fälligen Honorare.
1. Klick: Home
2. Klick: Mahnung fällig 2
3. Klick: Honorar 2026-018 · 03.10.2026 MFH Seestrasse 12 Honorar CHF 33'511.00 Mahnung fällig 1. fä…
4. Klick: 1. Mahnung
5. Klick: PDF erstellen
6. Klick: Ich habe die Mahnung gesendet
7. Klick: ×
8. Klick: Honorar 2026-015 · 04.09.2026 EFH Bergstrasse 4 Honorar CHF 7'026.50 Mahnung fällig 1. fäl…
9. Klick: 1. Mahnung
10. Klick: PDF erstellen
11. Klick: Ich habe die Mahnung gesendet
Hinweis: Weg über Home (Filter «Mahnung fällig»), weil eines der fälligen Honorare im Projekt EFH Bergstrasse 4 liegt. Misst Sackgasse 2: nach der Mahnung kein Hinweis auf weitere fällige Honorare.
Abgefangen: download Mahnung-1-2026-018.pdf; download Mahnung-1-2026-015.pdf

**Ziel 8:** Komm von der Landingpage in die App.
1. Klick: Testversion
2. Klick: Mit Beispielprojekt starten
