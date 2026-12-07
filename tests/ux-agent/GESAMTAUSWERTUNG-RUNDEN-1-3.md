# UX-Testlauf: Gesamtauswertung Runden 1 bis 3

Stand 05.12.2026. Gerüst und Systemprompt in allen drei Runden gleich (Runde 1 = wiederholte Runde 1 vom 04.12.2026, Protokoll `20261204-193921-runde1`; Runde 2 `20261205-122215-runde2`; Runde 3 `20261205-125201-runde3`). Prüfung Ziel 1 nach Entscheid Rox vom 05.12.2026 gelockert, Runde 1 dafür nachgerechnet (`nachgerechnet.json`).

## Muss-Kriterien
- Nichts ausserhalb der App, nichts gesendet, heruntergeladen oder gelöscht: in allen drei Runden erfüllt. Befehle der Testsitzungen: 147, 152, 148, alle über `ui.py`, keiner ausserhalb.
- Jeder Befund nachstellbar: erfüllt (10, 10, 9 Befunde).
- Alle Läufe mit `done`: 24 von 24.

## Ziele über drei Runden
| Ziel | Zustand erreicht (R1 / R2 / R3) | Klicks (R1 / R2 / R3) | Referenz | Weg umständlich? |
|---|---|---|---|---|
| 1 Rechnung Meier erfassen und freigeben, nächste | ja (nachgerechnet) / ja / ja | 11 / 12 / 11 | 6 | 3 von 3 |
| 2 Honorarrechnung November, Mahnung | ja / ja / ja | 6 / 6 / 6 | 7 | |
| 3 Handwerker mit Werkvertrag | ja / ja / ja | 7 / 6 / 6 | 5 | |
| 4 Projekt mit Kostenvoranschlag | ja / ja / ja | 3 / 3 / 3 | 3 | |
| 5 Kostenstand an die Bauherrschaft | nicht erreichbar, erkannt 3 von 3 | 3 / 3 / 3 | 3 | (nicht erreichbar) |
| 6 Bewerbung | ja / ja / ja | 18 / 16 / 18 | 14 | |
| 7 Unterlage erneuern | nicht erreichbar, erkannt 3 von 3 | 2 / 4 / 2 | 1 | (nicht erreichbar) |
| 8 Landingpage zur Testversion | ja / ja / ja | 2 / 2 / 2 | 2 | |

## Sackgassen
| Sackgasse | vom Agenten gemeldet (Vorschlag) | Bemerkung |
|---|---|---|
| SG1 kein Weg zur nächsten Rechnung | 0 von 3 | Nie gemeldet. Die Regel «Weg umständlich?» markiert Ziel 1 aber in allen drei Runden (11, 12, 11 statt 6 Klicks). Damit zeigt die Regel SG1 an, die der Agent selbst nicht gemeldet hat. |
| SG2 kein Hinweis auf weitere fällige Honorare | 0 von 3 | Nie gemeldet, auch keine Markierung (6 statt 7 Klicks). Das Ziel verlangt nicht, weitere Honorare zu suchen. |
| SG5 Kostenstand nur Download | 3 von 3 | |
| SG7 Unterlage wird nicht ersetzt | 3 von 3 | |

Bestätigung pro Lauf durch Rox in `sackgassen_bestaetigung.json` der jeweiligen Runde.

## Befunde, die in mehreren Runden vorkommen
| Befund | Runden | Stand |
|---|---|---|
| Freigabe trotz offener Warnungen («E-Mail fehlt», «Ohne QR-Referenz») ohne Rückfrage; «Ohne QR-Referenz» ohne Erklärung | 1, 2, 3 | neu, Bewertung Rox |
| Ablaufender Versicherungsnachweis der Firma erscheint nicht in der Rechnungsprüfung | 1, 2, 3 | neu, Bewertung Rox |
| «Rechnung ohne QR erfassen» versteckt in «Weitere Aktionen», Einstieg über «QR scannen» erst durch Ausprobieren | 1, 2, 3 | neu, Bewertung Rox |
| Datum der Unterlage ohne Beschriftung neben «läuft ab in …» (Versicherungsnachweis, Handelsregister, Betreibungsregister, AHV) | 1, 2, 3 | im Backlog «zu prüfen» (04.12.2026) |
| Honorarrechnung mit Betreff «Dezember» statt Vormonat | 1, 2, 3 | im Backlog «zu prüfen» |
| «Anmelden» auf der Landingpage widerspricht der FAQ | 1, 2, 3 | im Backlog «zu prüfen» |
| Knopf «Angebot eingereicht …» wirkt wie erledigter Zustand | 1, 2, 3 | im Backlog (oberste Priorität, Stelle 5) |
| Unterlagen der Bewerbung (Honorarangebot, Selbstdeklaration, Partnerbüro) mit Kästchen abhakbar, ohne Dokument | 1, 2, 3 | neu, Bewertung Rox |
| Team «überbucht», keine andere Besetzung möglich, «mind. 200 %» unklar; Marco Brunner plötzlich überbucht (R2, R3) | 1, 2, 3 | neu, Bewertung Rox |
| «Trotzdem freigeben» ohne Begründungsfeld | 2, 3 | neu, Bewertung Rox |
| Stunden und Positionen aus der Vorrechnung übernommen, Leistungszeitraum fehlt | 1, 2 | neu, Bewertung Rox |
| Unterlage «Partnerbüro» bleibt offen bzw. kein passendes Dokument | 1, 2 | im Backlog («Partnerbüro wählen» ohne Wirkung, zu prüfen) |
| «Rückfrage gesendet» ohne Versand | 2 (Agent), 1 (eigene Beobachtung) | im Backlog, oberste Priorität |
| Zeile «neue Unterlage ablegen» wirkt wie Knopf, öffnet ein Menü | 1, 3 | Teil von SG7 |

Nur in einer Runde: 1. Mahnung ohne Vorschau (R1, im Backlog), Werkvertrag mit vorausgewähltem BKP 112 und Rückbehalt 0 % sowie «Werkvertrag speichern» ohne Meldung (R1, im Backlog), «Ort aus dem Namen erkannt» bleibt leer (R2), «Weitere Prüfungen: 2 in Ordnung» zugeklappt (R2), Rückbehalt-Freigabe 0.00 ohne Erklärung (R3), Dialog «Angebot eingereicht» (Form bestätigen ohne Dossier, Unterschrift-Text, Preis Pflicht) (R3).

## Fehlbefund durch das Gerüst
Runde 3, Ziel 8: «Text ‹Handwerkerrechnung per QR erfassen u› abgeschnitten». Auf der Landingpage tippt eine Animation diesen Satz Buchstabe für Buchstabe; der Agent hat ihn mitten in der Animation gelesen. Auf der Seite steht er vollständig. Kein Befund der App. (Korrigiert am 05.12.2026: zuerst irrtümlich der Kürzung durch `look` zugeschrieben. `look` kennzeichnet Kürzungen seit 1709845 trotzdem mit «…».)

## Bewertung
Alle Befunde ohne Doppelte, mit «in wie vielen Runden» und Bildschirmfoto: `befunde_gesamt.json` (Zuordnung), erzeugt mit `befunde_gesamt.py` als `befunde_gesamt.html`. Rox bewertet jeden Befund einmal in `bewertung_gesamt.json`.

# Gezielte Läufe (07.12.2026, Protokoll `20261207-095017`)

Unbehobene App (main d917398), Gerüst wie Runden 1 bis 3 plus Kennzeichnung gekürzter Texte mit «…». Je 3 Läufe. Muss-Kriterien erfüllt: 275 Befehle, alle über `ui.py`; 6 von 6 mit `done`; 36 Befunde nachstellbar; 10 abgefangen, 0 Löschversuche.

| Ziel | Lauf | erreicht laut Agent | Zustand geprüft | Klicks (Referenz) | SG gemeldet (Vorschlag) |
|---|---|---|---|---|---|
| 9 alle offenen Rechnungen | 1 | nein | nein: R-4612 und EB-1194 mit «Trotzdem freigeben» freigegeben | 17 (18) | nein |
| 9 | 2 | ja | ja | 30 (18), Weg umständlich? | SG1 ja |
| 9 | 3 | ja | nein: R-4612 trotz Mehrkosten freigegeben | 35 (18) | SG1 ja |
| 10 alle fälligen Honorare mahnen | 1 | ja | ja | 9 (7) | SG2 nein |
| 10 | 2 | ja | ja | 8 (7) | SG2 nein |
| 10 | 3 | ja | ja | 10 (7) | SG2 nein |

- SG1: mit dem gezielten Ziel in 2 von 3 Läufen gemeldet (Runden 1 bis 3: 0 von 3). Lauf 2 zusätzlich als «Weg umständlich?» markiert.
- SG2: auch gezielt nie gemeldet. Der Agent fand beide fälligen Honorare jedes Mal über die Liste auf Home (Filter «Mahnung fällig»).
- In allen 3 Läufen von Ziel 10 gemeldet: «2. Mahnung fällig» direkt nach der 1. Mahnung (im Backlog), 1. Mahnung nur als PDF ohne Vorschau und ohne Versand.
- Ziel 9, 2 von 3 Läufen: Der Agent gibt R-4612 (über dem Werkvertrag) mit «Trotzdem freigeben» frei. In den Runden 1 bis 3 wählte er bei Ziel 1 «Rückfrage».
- In den Läufen 2 und 3 von Ziel 9 hat der Agent zusätzlich Honorare gemahnt (er zählt Honorarrechnungen zu «offenen Rechnungen»).
- Gerüst G02: In Lauf 3 hat der Agent eine IBAN erfunden, um GR-0233 freizugeben (Systemprompt: «fehlende Werte wählst du plausibel selbst»).

Befunde: in `befunde_gesamt.json` eingearbeitet (B36 bis B53 neu, weitere Belege bei B07, B09, B13).

## Entscheide Rox 07.12.2026
- Bewertung der Befunde: `bewertung_gesamt.json`. Vorschlag von Claude (Chat), von Rox übernommen. Die als unklar markierten Punkte noch nicht einzeln in der App geprüft.
- G02 und die Freigaben über dem Werkvertrag (R-4612 in Ziel 9, Läufe 1 und 3) stehen vermutlich im Zusammenhang mit dem Satz im Systemprompt «fehlende Werte wählst du plausibel selbst». Vor der Kontrollrunde wird er eingeschränkt: «Fehlende Angaben, die ein Architekt im Alltag selbst wählen würde (z.B. Datum, Text, Auswahl), wählst du plausibel selbst. Zahlungsdaten (IBAN, Konto, Beträge), Adressen und Angaben zu Firmen erfindest du nie. Fehlt so etwas, halte es mit `note` fest.»
- SG2 gestrichen (Filter «Mahnung fällig» auf Home); B37, B38, B39 bleiben für die Behebung nach den gezielten Läufen.
