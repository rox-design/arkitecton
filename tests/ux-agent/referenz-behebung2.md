# Referenz UX-Agent: Klicks und Eingaben pro Ziel (Stand 08.12.2026, Branch behebung-2, nur Ziele 1, 2, 9, 10)

Von Rox bestätigt am 04.12.2026, Ziele 9 und 10 am 05.12.2026.

Gezählt mit denselben Werkzeugen wie der Agent (tests/ux-agent/uiengine.py), Computer 1280 × 900.
Klick: Knopf, Link, Reiter, Kachel, Kästchen oder «zurück». Eingabe: Text tippen, Auswahl in einer Liste oder Datei wählen.
Start: Ziele 1 bis 7, 9 und 10 in der App nach «Mit Beispielprojekt starten» (MFH Seestrasse 12, Übersicht); Ziel 8 auf der Landingpage.

| Ziel | Klicks / Eingaben | Ende des Ablaufs | Zustand geprüft |
|---|---|---|---|
| 1 | 7 / 1 | Rechnung der Meier Malerei mit Grund freigegeben (ohne QR-Referenz), nächste Rechnung «Zu prüfen» geöffnet | ja |
| 2 | 9 / 1 | Honorarrechnung November gespeichert, 1. Mahnung als PDF erstellt (abgefangen) und als gesendet bestätigt | ja |
| 9 | 18 / 0 | Alle 5 Rechnungen «Zu prüfen» bearbeitet: AK-739, 2026/0912, EB-1180 freigegeben; R-4612 und EB-1194 auf Rückfrage | ja |
| 10 | 11 / 0 | 1. Mahnung für das fällige Honorar in MFH Seestrasse 12 und das in EFH Bergstrasse 4, PDF je abgefangen | ja |

## Wege

**Ziel 1:** Erfasse die Rechnung der Meier Malerei aus der Testdatei, prüfe sie und gib sie frei. Danach die nächste offene Rechnung.
1. Klick: Rechnungen
2. Klick: QR scannen
3. Eingabe: Datei: MUSTER Rechnung Meier Malerei Akonto 1.pdf
4. Klick: Übernehmen
5. Klick: Trotzdem freigeben
6. Klick: Betrag geprüft
7. Klick: Trotzdem freigeben
8. Klick: Nächste Rechnung: Elektro Brunner AG Akonto 1 · EB-1180 CHF 28'000.00 ›
Hinweis: Stand behebung-2 (08.12.2026): «Ohne QR-Referenz» ist eine Warnung zum Geld, die Freigabe verlangt einen Grund. SG1 behoben: «Nächste Rechnung» direkt in der geöffneten Rechnung.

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
