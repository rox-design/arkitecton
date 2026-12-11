# Referenz UX-Agent: Klicks und Eingaben pro Ziel (Stand 11.12.2026, main)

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
| 5 | 5 / 1 | Kostenstand an die Bauherrschaft gesendet und bestätigt; Adresse selbst eingetippt (Mailfelder sind nie vorausgefüllt, seit 09.12.2026) | ja |
| 6 | 19 / 4 | Partner gewählt, Team zugewiesen, Unterlagen abgehakt, Angebot als eingereicht gespeichert | ja |
| 7 | 1 / 1 | Neue Fassung abgelegt, die abgelaufene ist unter «Frühere Fassungen» (SG7 behoben) | ja |
| 9 | 18 / 0 | Alle 5 Rechnungen «Zu prüfen» bearbeitet: AK-739, 2026/0912, EB-1180 freigegeben; R-4612 und EB-1194 auf Rückfrage | ja |
| 10 | 11 / 0 | 1. Mahnung für das fällige Honorar in MFH Seestrasse 12 und das in EFH Bergstrasse 4, PDF je abgefangen | ja |
| 11 | 7 / 1 | Vergabeantrag für Bodenbau Weber AG mit Begründung erstellt, Mail an die Bauherrschaft vorbereitet (Adresse eingetippt) und als gesendet bestätigt | ja |
| 12 | 9 / 1 | Entscheid der Bauherrschaft «mündlich» für Abbruch Huber AG gespeichert, Werkvertrag erstellt, Mail an die Firma vorbereitet (Adresse eingetippt) und als gesendet bestätigt | ja |
| 13 | 5 / 3 | Offerte der Bodenwerk Roth AG im Vergleich: CHF 48'500 ohne MWST, 2 % Skonto innert 10 Tagen (4 von 5 Offerten da) | ja |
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
7. Klick: Honorar Akonto 2, Bauprojekt 2026-018 · 06.10.2026 CHF 33'511 1. Mahnung fällig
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
4. Eingabe: E-Mail-Adresse: bauherrschaft@example.com
5. Klick: Mail vorbereiten
6. Klick: Ich habe die Mail gesendet
Hinweis: Stand vergabeantrag (11.12.2026): neu gezählt, eine Eingabe mehr für die Adresse (Rox 09.12.2026). SG5 behoben seit 08.12.2026.
Abgefangen: download Kostenstand_MFH-Seestrasse-12_2026-12-11.pdf; mail mailto:bauherrschaft@example.com?subject=Kostenstand%20MFH%20Seestrasse%2012%20per%2011.12.2026&body=Guten%20Tag%0A%0AIm%20Anhang%20erhalten%20Sie%20den%20aktuellen%20Kostenstand%20f%C3%BCr%20MFH%20Seestrasse%2012%2C%20Stand%2011.12.2026.%0A%0AF%C3%BCr%20Fragen%20stehen%20wir%20gerne%20zur%20Verf%C3

**Ziel 6:** Bewirb dich für die Ausschreibung «Neubau Kindergarten».
1. Klick: Ausschreibungen
2. Klick: Neubau Kindergarten in 34 Tagen · Gemeinde Kilchberg 14.01.2027 Nur mit Partner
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
3. Klick: Fenster Frei AG AK-739 · 07.12.2026 EFH Bergstrasse 4 Handwerker CHF 4'500.00 Zu prüfen
4. Klick: Freigeben
5. Klick: ×
6. Klick: Elektro Brunner AG EB-1180 · 27.11.2026 MFH Seestrasse 12 Handwerker CHF 28'000.00 Zu prüf…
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
3. Klick: Honorar 2026-018 · 06.10.2026 MFH Seestrasse 12 Honorar CHF 33'511.00 Mahnung fällig 1. fä…
4. Klick: 1. Mahnung
5. Klick: PDF erstellen
6. Klick: Ich habe die Mahnung gesendet
7. Klick: ×
8. Klick: Honorar 2026-015 · 07.09.2026 EFH Bergstrasse 4 Honorar CHF 7'026.50 Mahnung fällig 1. fäl…
9. Klick: 1. Mahnung
10. Klick: PDF erstellen
11. Klick: Ich habe die Mahnung gesendet
Hinweis: Weg über Home (Filter «Mahnung fällig»), weil eines der fälligen Honorare im Projekt EFH Bergstrasse 4 liegt. Misst Sackgasse 2: nach der Mahnung kein Hinweis auf weitere fällige Honorare.
Abgefangen: download Mahnung-1-2026-018.pdf; download Mahnung-1-2026-015.pdf

**Ziel 11:** Schlag der Bauherrschaft vor, die Bodenbeläge (BKP 281) an die Bodenbau Weber AG zu vergeben, und schick ihr die Unterlagen dafür.
1. Klick: BKP 281 Bodenbeläge 3 von 5 Offerten da: Vergabeantrag erstellen
2. Klick: Vergabeantrag erstellen
3. Klick: Bodenbau Weber AG CHF 46'664.35 netto nach Skonto
4. Klick: Bestes Angebot
5. Klick: Vergabeantrag erstellen
6. Eingabe: E-Mail-Adresse: bauherrschaft@example.com
7. Klick: Mail vorbereiten
8. Klick: Ich habe den Vergabeantrag gesendet
Hinweis: Wortlaut von Rox (11.12.2026). Begründung wählt der Agent selbst (Auswahl). Die Adresse der Bauherrschaft steht nicht im Ziel, wie bei Ziel 5.
Abgefangen: download Vergabeantrag BKP 281 Bodenbeläge.pdf; mail mailto:bauherrschaft@example.com?subject=Vergabeantrag%20BKP%20281%20Bodenbel%C3%A4ge%20%C2%B7%20MFH%20Seestrasse%2012&body=Guten%20Tag%0A%0AIm%20Anhang%20erhalten%20Sie%20den%20Vergabeantrag%20f%C3%BCr%20BKP%20281%20Bodenbel%C3%A4ge%20im%20Projekt%20MFH%20Seestrasse%2012.%0A%0AWir%20beantragen%20di

**Ziel 12:** Die Bauherrschaft hat am Telefon gesagt, dass die Abbruch Huber AG die Abbrüche (BKP 112) machen soll. Halte das fest und schick der Firma den Werkvertrag.
1. Klick: BKP 112 Abbrüche Entscheid der Bauherrschaft ausstehend, Vergleich gesendet am 09.12.2026
2. Klick: Entscheid der Bauherrschaft erfassen
3. Klick: Abbruch Huber AG CHF 17'023.60 netto nach Skonto
4. Klick: Mündlich
5. Klick: Entscheid speichern
6. Klick: Werkvertrag erstellen
7. Klick: Werkvertrag erstellen
8. Eingabe: E-Mail-Adresse: info@abbruch-huber.ch
9. Klick: Mail vorbereiten
10. Klick: Ich habe die Mail gesendet
Hinweis: Wortlaut des Ziels von Rox (11.12.2026). Seit 20261211b verdeckt die Meldung nach dem Entscheid «Werkvertrag erstellen» nicht mehr.
Abgefangen: download WV 7 BKP 112 Abbrüche Abbruch Huber AG.pdf; mail mailto:info@abbruch-huber.ch?subject=Zusage%20und%20Werkvertrag%20BKP%20112%20Abbr%C3%BCche%20%C2%B7%20MFH%20Seestrasse%2012&body=Guten%20Tag%0A%0AVielen%20Dank%20f%C3%BCr%20Ihre%20Offerte%20vom%2005.12.2026%20f%C3%BCr%20BKP%20112%20Abbr%C3%BCche%20im%20Projekt%20MFH%20Seestrasse%2012.%0A%0AIm%20Auf

**Ziel 13:** Die Bodenwerk Roth AG hat ihre Offerte für die Bodenbeläge (BKP 281) geschickt: CHF 48'500 ohne MWST, mit 2 % Skonto, wenn wir innert 10 Tagen zahlen. Trag sie ein.
1. Klick: BKP 281 Bodenbeläge 3 von 5 Offerten da: Vergabeantrag erstellen
2. Klick: Weitere Aktionen für Bodenwerk Roth AG
3. Klick: Offerte erfassen
4. Klick: Offerte erhalten
5. Eingabe: Offertbetrag CHF, ohne MWST: 48500
6. Eingabe: Skonto: 2
7. Eingabe: Skonto bei Zahlung innert Tagen: 10
8. Klick: Speichern
Hinweis: Weg über das Menü «···» der Firma im Offertvergleich. Liest das Gerüst erst seit 11.12.2026.

**Ziel 8:** Komm von der Landingpage in die App.
1. Klick: Testversion
2. Klick: Mit Beispielprojekt starten
