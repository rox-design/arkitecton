# arkitecton backlog

Ideas decided for later. Each entry says why it waits.

## Oberste Priorität: Die App behauptet nie, etwas sei gesendet, wenn es nicht passiert ist (Entscheid Rox 04.12.2026)

Gefunden im UX-Testlauf Runde 1 (Ziel 1 und 2). Regel: «gesendet», «versendet», «eingereicht» oder eine erledigte Mahnstufe erscheinen nur, wenn das wirklich geschehen ist oder das Büro es ausdrücklich bestätigt hat.

**Grundsatz für die Behebung (Entscheid Rox 05.12.2026):** Das ist ein Grundsatzfehler, nicht fünf einzelne. Ein Status wie «gesendet», «angefragt», «abgesagt», «eingereicht» (und eine erledigte Mahnstufe) ändert sich erst, wenn das Büro es bestätigt, z.B. «Ich habe die Mail gesendet». Bis dahin heisst es «vorbereitet». Gilt überall, wo die App eine Mail, ein PDF oder eine Eingabe nur vorbereitet oder öffnet.

**Reihenfolge (Entscheid Rox 05.12.2026):**
- Erster Schritt: erledigt und live seit 08.12.2026 (Version 20261208a): Offertvergleich (Stelle 3), Papiereingabe (Stelle 4), Knopf «Angebot eingereicht …» (Stelle 5), dazu Kostenstand an die Bauherrschaft mit Bestätigung.
- Nach den gezielten UX-Läufen: Rückfrage an den Handwerker (Stelle 1) und Honorar-Mahnung (Stelle 2), weil die gezielten Ziele genau diese Abläufe messen.

Betroffene Stellen (Prüfung im Code am 04.12.2026):
1. **Rückfrage an den Handwerker** (Rechnung, `mark-query` in `app.js`, Knopf in `js/07-invoices.js`): Die Rückfrage bietet Kopieren, Teilen, Gmail und E-Mail an. Der Knopf «Rückfrage gesendet» setzt aber den Status «Rückfrage», trägt «Rückfrage gesendet» in den Verlauf ein und meldet «Rückfrage gesendet · wartet auf Antwort», auch wenn keiner dieser Wege benutzt wurde. Im UX-Test hat der Agent genau so getippt.
2. **Mahnung zur Honorarrechnung** (`fee-remind` in `app.js`): «1. Mahnung» lädt sofort das PDF, ohne Vorschau und ohne Bestätigung, und zählt die Stufe als erledigt («1. Mahnung erstellt»). Die nächste Stufe baut darauf auf, obwohl nichts versendet wurde.
3. **Mails im Offertvergleich** (`mailGo` und `mailDone` in `js/12-quotes.js`): «Senden» und «Mit Gmail senden» öffnen nur das Mailprogramm oder Gmail. Die Meldung sagt ehrlich «Mail geöffnet: bitte senden», gespeichert wird aber sofort «angefragt am …» (Anfrage), «Werkvertrag gesendet am …», «Absage gesendet am …» (Firma gilt als abgesagt) und der Vergleich an die Bauherrschaft als gesendet.
4. **Papiereingabe bei Ausschreibungen** (`t-paper` in `app.js`, Zeile in «Nächster Schritt» in `js/06-views.js`): Schon das Antippen der Zeile «Auf Papier einreichen» vermerkt die Papiereingabe als versendet («Papiereingabe als versendet vermerkt», in den Angaben «· versendet»), ohne Bestätigung. Rückgängig ist möglich.
5. **Bewerbung einreichen** (`js/06-views.js`, `js/11-bids.js`): Nach «Bewerbung starten» heisst der Hauptknopf «Angebot eingereicht …» bzw. «Teilnahmeantrag eingereicht …». Er öffnet das Formular «Als eingereicht speichern», das Büro bestätigt also selbst. Die Beschriftung des Knopfs wirkt aber wie ein erledigter Zustand (Befund des Agenten, Ziel 6).

Geprüft ohne Befund: «Anfrage noch nicht gesendet» und «nicht gesendet» im Offertvergleich (stimmen), Einladung von Kollegen (vermerkt nichts als gesendet), Hinweis zur Sicherung in den Einstellungen, Beispieltext im Verlauf «Rückfrage gesendet: Ausmass Position 3 fehlt» (Beispieldaten).

## Fragen an das Testbüro (Rox, 08.12.2026, auch im FigJam)

Punkte, die von einer Antwort abhängen, werden erst danach entschieden oder gebaut.

1. **Regie:** Wie sammelt und prüft ihr die Regierapporte (Stunden, Material)? Wo liegen sie, wer unterschreibt sie? Gebt ihr Regie ohne Rapporte nie frei? Hängt: B40, Entscheid EB-1194.
2. **Rückbehalt:** Wann gebt ihr den Rückbehalt frei: mit der Schlussrechnung, nach der Abnahme oder gegen einen Garantieschein? Hängt: Ablauf Rückbehalt bis Garantieende (unten).
3. **Abnahme und Garantie:** Macht ihr eine Abnahme mit Mängelliste? Gibt es eine Garantieabnahme vor Ende der Garantiefrist, und wer erinnert daran? Hängt: Ablauf Rückbehalt bis Garantieende (unten).
4. **Zahlung durch die Bauherrschaft:** Zahlt die Bauherrschaft den freigegebenen Betrag (nach Rückbehalt) mit der QR-Referenz der Handwerkerrechnung? Gibt das Probleme bei der Bank oder beim Handwerker? Hängt: eigener QR-Zahlteil der Zahlungsfreigabe (Teilzahlung mit QR-Referenz).
5. **Originalrechnung:** Bekommt die Bauherrschaft die Originalrechnung von euch mit der Zahlungsfreigabe, oder direkt vom Handwerker? Hängt: Anhang der Originalrechnung ohne Zahlteil (Seite 3 der Zahlungsfreigabe).
6. **Unterschriften:** Wer unterschreibt die Zahlungsfreigabe bei euch: Architekt, Bauleitung, Bauherrschaft? Hängt: Unterschriftsfelder im PDF der Zahlungsfreigabe.
7. **Honorarrechnung:** Schreibt ihr einen Leistungszeitraum auf die Honorarrechnung (z.B. «November 2026»)? Hängt: B12.
8. **Versand bestätigen:** Ist der Knopf «Ich habe die Mail gesendet» im Alltag zumutbar, oder vergesst ihr ihn? Hängt: Grundsatz «vorbereitet statt gesendet» (oberste Priorität oben).
9. **Formulare für Ausschreibungen:** Dürfen wir leere Formulare aus früheren Ausschreibungen haben (Word oder PDF), zum Testen? Hängt: Formular-Agent, Schritt 4 (`agent-sandbox`).
10. **QR-Zahlteil:** QR-Zahlteil der Zahlungsfreigabe mit eurer Banking-App scannen (nicht zahlen): Stimmen Empfänger, Betrag, Referenz und Mitteilung? Hängt: eigener QR-Zahlteil der Zahlungsfreigabe (Rox testet vorerst nicht selbst, Prüfung mit der Bibliothek `qrbill` und unabhängiger Dekodierung genügt für den Live-Gang).
11. **Skonto:** Rechnet ihr Skonto auch in die Werkvertragssumme und bei der Prüfung der Rechnungen ein, oder nur im Vergleich? Hängt: Skonto im Offertvergleich (in euren Vergabeanträgen steckt es im «Netto inkl. MWST»), Werkvertragssumme und Prüfung der Rechnungen bleiben bis zur Antwort ohne Skonto (Rox, 09.12.2026).
12. **Budget und allgemeiner Abzug:** Was zählt bei euch im Budget als vergeben: das Netto der Offerte oder die Total Arbeitsvergabe mit Regie und Rundung? Und worauf bezieht sich der allgemeine Abzug? Hängt: «Vergeben» im Budget (bleibt vorerst wie heute), allgemeiner Abzug im Offertvergleich (Rox, 09.12.2026).
13. **Total Arbeitsvergabe:** Wie legt ihr die Total Arbeitsvergabe fest: aufgerundet, gleich dem KV oder frei? Hängt: Vorausfüllen im Vergabeantrag (bis dahin leer, Rox 09.12.2026).
15. **Vorlagen Selbstdeklaration:** Könnt ihr uns die leeren Vorlagen der Selbstdeklarationen schicken, so wie sie in den Ausschreibungsunterlagen kamen (Word oder PDF)? Hängt: Formular-Agent, Schritt 4 (Ausfüllen testen).
16. **Selbstdeklarationen der Partner:** Wie sammelt ihr bei Teambewerbungen die Selbstdeklarationen der Partner ein, und wer prüft sie vor der Abgabe? Hängt: Liste «welches Formular von wem, erhalten» (Vorschlag, nicht gebaut).
17. **Aufwand Präqualifikation:** Wie lange braucht ihr für eine Präqualifikation, und welcher Teil kostet am meisten Zeit? Hängt: Reihenfolge Formular-Agent (Ausfüllen, Prüfen, Referenzen vorschlagen).
18. **Weitere Beteiligte:** Muss «Weitere Beteiligte» in einer Selbstdeklaration immer ausgefüllt sein, oder darf es leer bleiben? Hängt: Prüfregel R1 im Agenten-Test (bis dahin «unklar», Entscheid Rox 10.12.2026).

## Befunde der Kontrollrunde 08.12.2026 (Entscheid Rox: Backlog)

- **N5:** Nach dem Erfassen per QR erscheint «Rechnung öffnen» erst nach einem neuen Aufbau des Fensters (die Datei wird im Hintergrund gespeichert). Ergänzt B42.
- **N6:** «QR-Rechnung ohne Referenz» hat einen grünen Haken ohne Erklärung, ob das in Ordnung ist.
- **N7 (Rest):** Text der Mahnung im Mahnfenster anpassbar machen.
- **N9:** Eine Akonto-Rechnung zeigt «Alle Prüfungen in Ordnung», obwohl eine frühere Akonto derselben Firma noch auf Rückfrage steht (Beispiel AK-739 und AK-738).
- **N11:** Projektwechsel über die Seitenleiste landet im gleichen Reiter des anderen Projekts (z.B. Honorar). Erledigt mit `navigation` (keine Projektliste mehr in der Leiste); Wechsel über den Projektnamen oben bleibt im selben Reiter (Entscheid Rox 09.12.2026). Gehört zum Branch `navigation`.
- **N12:** «QES» im Büroprofil wird nirgends erklärt.

## Ablauf Rückbehalt bis Garantieende (Entscheid Rox 08.12.2026, nicht bauen vor der Klärung mit dem Testbüro, Fragen 2 und 3)

Heute in der App (geprüft 08.12.2026):
- Akonto: Rückbehalt in % aus dem Werkvertrag, sonst aus den Einstellungen, wird abgezogen und pro Rechnung festgehalten.
- Schlussrechnung: gibt mit ihrer Freigabe automatisch alle Rückbehalte der Akonto frei, ohne Bedingung.
- Abnahme: nur als Dokumentart «Abnahmeprotokoll / Mängelliste» bei der Firma, ohne Datum, ohne Mängel, ohne Status.
- Garantieschein: Dokumentart mit «Garantie endet am» und Warnung vor Ablauf; nicht mit dem Rückbehalt verbunden.
- Garantiefrist und Garantieabnahme: nur als Text im Werkvertrag (SIA 118, zwei Jahre ab Abnahme); keine Frist, keine Erinnerung.
- Bauabrechnung (PDF): führt «Rückbehalte, Auszahlung gegen Garantieschein» als offenen Posten, obwohl die Schlussrechnung ihn schon freigibt.

Ziel:
1. Akonto: Rückbehalt abziehen (gibt es).
2. Abnahme des Werks mit Protokoll und Mängelliste.
3. Schlussrechnung: Freigabe des Rückbehalts nicht automatisch, sondern als eigener Schritt mit Bedingung (Abnahme erfolgt, keine wesentlichen offenen Mängel, oder Garantieschein erhalten).
4. Garantieschein als Unterlage der Firma mit «Gültig bis» und Warnung vor Ablauf.
5. Garantieabnahme vor Ende der Garantiefrist, mit Erinnerung rechtzeitig vorher.
6. Ende: Garantieschein zurückgeben oder abgelaufen.

Prozentsätze und Fristen nicht fest einbauen, sondern aus dem Werkvertrag bzw. den Einstellungen.

## Konzept: Firmenverzeichnis (Entscheid Rox 08.12.2026, bauen erst nach `behebung-2`)

- Eigener Bereich «Firmen» in der Navigation, nicht im Büroprofil: das Büroprofil ist das eigene Büro, Firmen sind extern und werden täglich gebraucht.
- Ein Verzeichnis über alle Projekte. Pro Firma: Name, Adresse, IBAN, E-Mail, Telefon, Kontaktperson, Fachgebiete (BKP), Anzahl Mitarbeitende (ca., freiwillig), Unterlagen (z.B. Versicherungsnachweis, mit Ablauf), Notizen.
- Fachgebiete werden laufend aus Werkverträgen und Offerten ergänzt; was das Büro von Hand entfernt, bleibt entfernt.
- Werkvertrag, Offertvergleich und «＋ Handwerker erfassen» im Projekt wählen aus dem Verzeichnis; eine neue Firma landet immer dort. Bestehende Firmen behalten ihre Kennung.
- Heute (Stand 08.12.2026): Firmen nur pro Projekt (Reiter Handwerker), Seite der Firma mit allen Projekten und Unterlagen, Formular mit Name, Adresse, IBAN, E-Mail, Telefon; keine Kontaktperson, keine Notizen, Fachgebiete nur abgeleitet, keine zentrale Liste (nur «Aus Ihrem Büro zuweisen» und Excel-Export).

## Eigener QR-Zahlteil in der Zahlungsfreigabe (gebaut 08.12.2026 auf `behebung-2`)

- Teilzahlung mit QR-Referenz mit dem Testbüro bestätigen.
- Rox testet vor dem Live-Gang mit einer Banking-App (scannen, nicht zahlen).

## Werkverträge mit abgezogenem Skonto (Entscheid Rox 08.12.2026)

- Neue Werkverträge: Summe ohne Skonto, Skonto als Zahlungsbedingung. Bestehende Werkverträge mit abgezogenem Skonto findet `wvSkontoAffected()`; die Migration läuft erst, wenn Rox die Liste gesehen hat.

## Erledigt 08.12.2026 (`behebung-2`): «···» der Budget-Seite auf dem Handy

- Das Handy bietet jetzt «Kostenstand an die Bauherrschaft senden» und «Kostenstand als PDF» wie der Computer. Ein Test prüft für Rechnungen, Handwerker und Budget, dass jede Aktion vom Computer auch auf dem Handy steht. Die beiden Menüs zu einer Liste zusammenführen: offen (Architektur).

## Fehler: kein Abstand zwischen den Mahnstufen (gefunden 05.12.2026, Behebung nach den gezielten UX-Läufen)

- Direkt nach der 1. Mahnung meldet die App «2. Mahnung fällig», wenn die Honorarrechnung schon älter ist als die Schwelle der 2. Stufe. Beispiel: 2026-014 (EFH Bergstrasse 4), 95 Tage alt, Schwellen 60 / 90 / 120 Tage (Einstellungen): nach «1. Mahnung» sofort «2. Mahnung fällig».
- Ursache: `remDue` in `js/03-shell.js` rechnet die Stufe nur aus dem Alter der Rechnung, nicht aus dem Datum der letzten Mahnung.
- Behebung nach den gezielten UX-Läufen (Ziel 10 misst die Mahnungen). Entscheid Rox 05.12.2026: Ziel 10 ist nach den beiden 1. Mahnungen erreicht.

## Erledigt 08.12.2026: Datum beim Versicherungsnachweis ohne Beschriftung (UX-Testlauf Runde 1, 04.12.2026)

Behoben: «vom <Datum>» und «läuft ab am <Datum>, in N Tagen» in allen Dokumentlisten.

- Der Agent meldet einen Widerspruch: «Versicherungsnachweis vom 19.12.2025, läuft ab in 12 Tagen» bei heutigem Datum 04.12.2026.
- Prüfung damals: Die Beispieldaten stimmen. 19.12.2025 ist das Datum des Dokuments, der Ablauf ist am 16.12.2026 (in 12 Tagen). Die Dokumentzeile zeigt aber «1 KB · 19.12.2025 · läuft ab in 12 Tagen» ohne Beschriftung, das Datum liest sich als Ablaufdatum.
- Noch nicht beheben. Ursache in der Anzeige der Dokumentzeile (alle Dokumente mit Ablauf), nicht in den Beispieldaten.

## Offers as PDF: read single positions with AI (stage 3)

- **Today (stage 1):** an offer PDF is stored with the contract; the app suggests the total from the PDF text and the architect confirms it. Comparing positions with the final account still needs the offer as Excel.
- **Later (stage 3):** read every position (pos, text, quantity, unit, price) from any offer PDF with an AI model, so the offer/final-account comparison works without Excel.
- **Why it waits:** needs a server (the PDF leaves the device, API costs, data protection). Implement together with the server and cross-device sync decision.
- **Not planned:** stage 2 (rule-based reading of positions from PDF text). Every contractor lays out offers differently and scanned PDFs have no text, so it would often read wrong.
- **Open question for architects:** do contractors deliver SIA 451 files (Swiss data format for bills of quantities)? Those can be read exactly, without AI.

## Payment flow (learned from the first architect, 18.11.2026)

- The architect checks and releases contractor invoices; the release goes to the client (Bauherrschaft), who pays the contractors and the architect's fees.
- Consequence to review: wording such as «Zu zahlen» and «Bezahlt» describes what the client pays, not the architect; the payment recommendation PDF to the client is the central output.

## BKP catalogue licence

- The app ships the classic BKP up to 3 digits in `bkp.js` (list from tender-service.ch). Sub-items like 211.5 come from the office's own list (Settings › BKP list, Excel import), so the office holds the rights to it.
- The BKP belongs to CRB. Before selling arkitecton, clarify with CRB whether the full catalogue may be shipped, or license it.
- **Lizenz klären (Entscheid Rox 08.12.2026):** Der BKP ist © CRB. Vor dem kommerziellen Start bei CRB nachfragen, ob und wie die BKP-Liste in arkitecton verwendet werden darf. Den vollständigen Abgleich aller Bezeichnungen mit der offiziellen CRB-Liste machen wir erst danach.
- **Rechtliche Abklärung (Entscheid Rox 10.12.2026):** Dürfen Selbstdeklarationen von Partnerfirmen (Personendaten Dritter) zur Prüfung an eine KI-Schnittstelle gehen? Vor dem kommerziellen Start klären. Bis dahin geht im Produkt keine echte Selbstdeklaration eines Partners an eine KI-Schnittstelle.
- **Beispieldaten im Produkt (nicht dringend, Entscheid Rox 10.12.2026):** Beispieldaten im Produkt auf erfundene Adresse und erfundene Vergabestelle umstellen (heute Zugerstrasse 18 Wädenswil und Stadt Zürich, Amt für Hochbauten).
- **Abgleich 08.12.2026 (Teilprüfung):** 20 Positionen gegen einen gekürzten CRB-Auszug BKP 2017 (SN 506 500) geprüft, 17 gleich, 3 abweichend. Entscheid Rox: dort gilt der CRB-Wortlaut 2017: 11 «Räumungen, Terrainvorbereitungen», 112 «Rückbau», 24 «HLK-Anlagen, Gebäudeautomation». Umsetzung mit `behebung-2`.
- **Vier Listen, Ziel eine Quelle (Entscheid Rox 08.12.2026, Lösung noch offen):** (1) Katalog `bkp.js` (566 Einträge); (2) Liste des Büros (Einstellungen › BKP-Liste, `D.bkpList`), gewinnt über den Katalog; (3) Kostenvoranschlag des Projekts (`p.budget[].de`, Gruppennamen `p.bkpGroups`), gewinnt in Budget, Kacheln und Arbeitsgattungen; (4) `STD_BKP` in `js/01-core.js`: 16 Positionen mit eigenen Kurznamen (z.B. 285 «Malerarbeiten», 240 «Heizung, Lüftung, Klima»), Quelle der Beispiel-Kostenvoranschläge und der Auswahl «Andere BKP-Position» (dort fehlt der Katalog ganz). Darum zeigt 285 in den Beispieldaten «Malerarbeiten», der Katalog «Innere Oberflächenbehandlungen».

## Architecture before launch (from the code review, 19.11.2026)

- Done 19.11.2026: unit tests for the money logic and QR codes (`tests/unit.js`, run with `tests/run_unit.py`; `tests/check_all.sh` runs them together with the layout check).
- Done 19.11.2026: the code is split into `js/01-core.js` … `js/08-forms.js` and `app.js` (start-up), loaded in order by index.html. Next step later: ES modules with explicit imports instead of one shared global scope.
- Server sync with a schema version, replacing per-browser storage (see the sync decision).

## Echtheits-Code (Prüfsiegel) – Stand 20.11.2026
- Umgesetzt: Jedes Büro hat ein Schlüsselpaar (ECDSA P-256). Zahlungsfreigabe (ein Code pro Seite, max. 6 Rechnungen) und Visum (ein Code pro Rechnung) tragen einen signierten Mosaik-QR. `pruefen.html` prüft die Signatur im Browser, zeigt den Schlüssel-Fingerabdruck und merkt ihn sich pro Büro.
- Grenze ohne Server: Ein komplett nachgebauter Code mit eigenem Schlüssel wird nur erkannt, wenn das Gerät den echten Schlüssel des Büros schon kennt.
- Mit Server: Schlüsselregister pro Büro (Prüfseite fragt «gehört dieser Schlüssel zu diesem Büro?»), privater Schlüssel nicht mehr im Browser-Speicher, Widerruf bei Verlust, Prüfprotokoll der Scans.
- Option später: Logo des Büros im Code (grosses Paket).

## Architecture review 24.11.2026: fix with the server decision

Fixed on 24.11.2026 (version 20261126e): several tabs no longer overwrite each other (revision check, other tab reloads), a damaged saved state is kept aside and offered for download, restoring a backup no longer wipes documents first and can be undone, backup note corrected. Two escaping gaps fixed (names in the QES check, SIA phases).

To do together with the server and sync decision:
1. ~~**IDs**~~ Done 24.11.2026: new objects get random IDs (`i_` + 32 hex characters from a UUID). Existing IDs stay, they are unique within the office data; only new objects must be unique across devices. With the server: IDs come from the client, so offline-created objects merge without collisions.
2. **Signing key of the seal:** the private key sits in browser storage and in the backup file; whoever has the file can sign valid codes. Move signing to the server (key never leaves it), backup without the key.
3. ~~**Load time**~~ Done 24.11.2026: xlsx and jsQR load on first use and in the background after start; first start on a slow line 9 s → 3.4 s.
4. **Offline:** no service worker; without network the app does not start. Add one with a versioned cache.
5. ~~**Fonts:** self-host instead of Google Fonts.~~ Done 24.11.2026: Instrument Sans lies in `fonts/` (OFL), no request leaves the app.
6. ~~**Tests**~~ Done 24.11.2026: unit tests for tenders (eligibility with assigned people, key people, workload, QES, deadlines, appeal period, selective procedure, firm documents): 123 checks. End-to-end checks in `tests/e2e/` (flow, undo, tenders, storage safety, injection, accessibility, 320 px), run with `tests/run_e2e.sh`.
7. **Maintainability:** very dense lines (up to 1'300 characters), one shared global scope, no linter or formatter in the repo (ESLint ran clean on 24.11.). Add Prettier and ESLint, then ES modules.
8. **Example data:** example seeds and their 22 migrations are mixed with production code; move them into their own file that real offices never load.
9. ~~**Date at midnight**~~ Done 24.11.2026: `TODAY` moves forward in place when the day changes (checked every minute, on focus and when the app becomes visible) and the view redraws.

## Wegwerf-Adressen beim Abo (seit 01.12.2026)
- Umgesetzt im Entwurf `abo/`: Adressen von Wegwerf-Diensten (10-Minuten-Mail) werden bei «Weiter» abgewiesen, auch Unterdomains. Liste `wegwerf.txt` im Stamm (github.com/disposable-email-domains, CC0), dazu eine kurze feste Liste, falls die Datei nicht lädt.
- Mit dem Server: dieselbe Liste beim Anlegen des Kontos nochmals prüfen (die Prüfung im Browser lässt sich umgehen); MX-Eintrag der Domain prüfen (Domain muss Mail empfangen); ein Gratismonat pro Karte über den Fingerabdruck des Zahlungsanbieters (z.B. Stripe), ohne die Kartennummer zu speichern; wer schon einen hatte, zahlt ab dem ersten Tag. Liste regelmässig aktualisieren.
- Nicht geplant: nur Büro-Domains zulassen. Viele kleine Büros arbeiten mit Gmail.

## Teilnahmeformulare (seit 01.12.2026)
- Umgesetzt: Word-Formulare mit Formularfeldern (FORMTEXT) werden nach der Bezeichnung vor dem Feld ausgefüllt. Getestet mit dem Formular der Stadt Zürich (Sihlweid): 120 Felder.
- Offen: Formulare ohne Formularfelder (leere Tabellenzellen), PDF-Formulare (AcroForm), Ja/Nein-Kästchen der Selbstdeklaration aus gespeicherten Antworten des Büros, Angaben wie Gesellschaftskapital, Versicherung, Steueramt im Büroprofil. Doppelte Referenz in zwei Fachbereichen vermeiden, wenn genug Referenzen da sind.

## Teilnahmeformular: Regel live, Agent auf Eis (Stand 04.12.2026)
- Live seit 04.12.2026 (Version 20261204f): Word-Regel ohne KI markiert fehlende Angaben als «noch von Hand» mit ehrlichem Grund (gefilterte Beispieladresse heisst nicht «fehlt»), Rechtsform auch Sagl, Sàrl, SA, einfache Widersprüche (UID gegen MWST-Nummer, Anzahl im Büroprofil gegen Team), Hinweis «Anzahl Mitarbeitende aus der Teamgrösse abgeleitet, bitte prüfen», versteckter Text wird gemeldet, nicht beurteilt. Hinweise erscheinen beim Teilnahmeformular als Warnung.
- Agent auf Eis: Code nur auf dem Branch `agent-sandbox`, wird nicht gemergt. Weiter erst mit den Formularen vom Testbüro (Schritt 4: .doc, Formulare ohne Felder), dann jeder Fall mehrmals (z.B. 3 Läufe). Echter Lauf mit API (3b) erst danach und nur nach Ja von Rox.
- Probe vom 04.12.2026: Sperre hält; kein Leck zwischen nacheinander laufenden Sitzungen (Claude Code löscht den Sitzungsspeicher am Ende der Sitzung).

## Sackgassen aus dem FigJam (Stand 04.12.2026)
- Sackgassen 1, 2, 5, 7 bestätigt am 04.12.2026, Behebung nach dem UX-Testlauf (Branch `ux-agent`). Bis dahin nicht beheben, sie sind das Testmaterial für den Agenten.
- Stand 07.12.2026 (Entscheid Rox): Sackgasse 2 gestrichen, durch den Filter «Mahnung fällig» auf Home weitgehend gelöst. Es bleiben die Befunde zur Mahnlogik (B37 «2. Mahnung fällig» direkt nach der 1., B38 Spalte «Mahnstufe», B39 überfälliges Honorar ohne Knopf zum Mahnen), Behebung nach den gezielten Läufen. SG5 und SG7: behoben, live seit 08.12.2026 (Kostenstand senden, Unterlage ersetzen). SG1: nach den gezielten Läufen.
- Priorität nach den gezielten Läufen (Entscheid Rox 07.12.2026): zuerst alles rund um Freigabe und Zahlung, weil es um Vertrauen in Zahlen und Status geht: B01 (Freigabe trotz offener Warnungen ohne Rückfrage), B07 («Trotzdem freigeben» ohne Begründung), B45 (gerundete Beträge in der Liste), B47 (Freigabe ohne IBAN uneinheitlich), B53 (Kachel «Offene Rechnungen» stimmt nicht mit der Liste), dazu «vorbereitet statt gesendet» bei Rückfrage und Mahnung. Nummern aus `tests/ux-agent/befunde_gesamt.json` (Branch `ux-agent`).
  - 1: In der geöffneten Rechnung führt nach Freigabe oder «bezahlt» kein Weg zur nächsten Rechnung «Zu prüfen».
  - 2: Nach der Mahnung kein Hinweis auf weitere fällige Honorare, auch in anderen Projekten.
  - 5: Kostenstand nur als Download, kein Versand an die Bauherrschaft.
  - 7: Kein «Neue Version ablegen» im Menü einer Unterlage, auch nicht über die Zeile «neue Unterlage ablegen» im «Nächsten Schritt»; nach dem Ablegen bleibt die alte Unterlage «abgelaufen», der Punkt bleibt offen.
- Sackgasse 4 (neues Projekt ohne Hinweis auf den Kostenvoranschlag, Excel-Summen nicht geprüft) ist behoben.
- Zu prüfen, nach dem UX-Testlauf (beim Bauen des Gerüsts gesehen am 04.12.2026, nicht im Schlüssel des Tests):
  - In jedem Fenster ein Knopf ohne Bezeichnung (vermutlich die Fläche dahinter zum Schliessen).
  - Honorarrechnung: Felder Menge, Einheit und Ansatz ohne Beschriftung.
  - Ausschreibung: «Eignung nur mit Partner, Partnerbüro wählen» unter «Nächster Schritt» ohne sichtbare Wirkung.
  - Werkvertrag: neue Firma ohne Tipp auf «＋ … neu erfassen» führt beim Speichern nur zur Meldung «Firma suchen und wählen».
- Zu prüfen (Bemerkungen des UX-Agenten in Runde 1, 04.12.2026, nicht im Schlüssel):
  - Honorarrechnung: Betreff mit dem laufenden Monat (Dezember) vorausgefüllt, auch wenn für den Vormonat abgerechnet wird.
  - Landingpage: «Anmelden» vorhanden, laut FAQ aber keine Anmeldung; irritiert beim Einstieg.

## Texte der Oberfläche prüfen (ohne KI)
- Alle Texte der App gegen die Schreibregeln aus `CLAUDE.md` prüfen: keine Gedankenstriche, keine Genderformen, feste Begriffe. Als Skript über die Texte in `L(de,en)`, ohne Agenten. Vorgemerkt am 04.12.2026 (Auftrag UX-Agent, Abschnitt «Separat»).
