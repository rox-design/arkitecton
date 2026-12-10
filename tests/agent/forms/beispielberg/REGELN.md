# Prüfregeln für den Fall Beispielberg (freigegeben von Rox 10.12.2026, R1 ohne Ausnahme)

Grundlage ist nur das **leere** Formular: Feldbezeichnungen, Fussnoten, die Referenzregel und der Eingabetermin. Keine Regel enthält ein Wort, eine Zahl oder einen Namen aus den ausgefüllten Testformularen oder aus dem Antwortschlüssel. Jede Regel nennt ihre Quelle im leeren Formular.

Die Regeln laufen ohne KI, fest programmiert. Sie lesen die drei Feldarten des Formulars: Inhaltsfelder, alte Formularfelder und Tabellenzellen mit Linie (Bezeichnung links, Wert rechts). Ein PDF ohne Formularfelder lesen sie nicht: Sie melden dafür nur «Dokument ohne Felder, nicht geprüft».

## Was die Regeln aus dem leeren Formular lesen

| Angabe | Woher im leeren Formular |
|---|---|
| Eingabetermin | Seite 1: die Zeile mit Datum und «Uhr» |
| Referenzregel | Seite 5: der Satz über der ersten Referenz. Enthält er eine Anzahl Jahre vor dem Eingabetermin, gilt eine Frist; sonst nur «fertiggestellt» |
| Freiwillige Felder | Bezeichnung enthält «falls vorhanden», oder die Seite ist als «freiwillig» überschrieben (Seite 2) |
| Bedingte Abschnitte | Überschrift enthält «nur bei» oder «nur wenn» (Referenz 3) |
| Pflicht zur Bauleitung | Fussnote *** |
| Vollständigkeit | Seite 1, «Ausschluss»: unvollständige Selbstdeklarationen werden nicht berücksichtigt. Darum gilt jedes Feld als Pflichtfeld, das nicht freiwillig oder bedingt ist |

## Die Regeln

**R1 Pflichtfeld leer.** Jedes Feld, das nicht freiwillig ist, muss einen Wert haben. Ein Inhaltsfeld, das noch den grauen Platzhalter zeigt, gilt als leer. Ein bedingter Abschnitt darf ganz leer bleiben; ist er teilweise ausgefüllt, gelten alle seine Felder als Pflicht. Die Unterschrift wird nicht geprüft, weil vor dem Unterschreiben geprüft wird.
Quelle: «Ausschluss» (Seite 1), «falls vorhanden», «freiwillig», «nur bei».

> **Entscheid nötig (R1):** Auf Seite 1 steht in der linken Spalte eine Auswahl, die ihren Platzhalter zeigt. R1 prüft jedes Feld im Dokument und würde sie als leer melden. Ich könnte R1 auf Felder in der Wertespalte beschränken. Das wäre aber eine Annahme über den Aufbau, die ich nur kenne, weil ich die Falle selbst gebaut habe. Mein Vorschlag: R1 prüft alle Felder, ohne Ausnahme. Was dabei falsch gemeldet wird, zeigt der Lauf. Du entscheidest.

**R2 Datum unvollständig.** Ein Feld mit «Datum» in der Bezeichnung muss Tag, Monat und Jahr enthalten (z.B. 01.03.2027 oder 1. März 2027).
Quelle: Bezeichnung «Ort und Datum».

**R3 Datum nach dem Eingabetermin.** Ein Datum in einem Datumsfeld darf nicht nach dem Eingabetermin liegen.
Quelle: Eingabetermin auf Seite 1.

**R4 Referenz ausserhalb der Frist.** Nur wenn der Satz zur Referenzregel eine Frist nennt. Aus dem Feld «Baujahr (Baubeginn bis Bauende)» wird das letzte Jahr, wenn vorhanden mit Monat, als Bauende gelesen. Die Grenze ist der Eingabetermin minus die genannte Anzahl Jahre.
- Bauende vor dem Grenzjahr: «ausserhalb der Frist».
- Bauende im Grenzjahr ohne Monat: «Grenzfall, Monat fehlt».
- Kein Jahr lesbar: «Bauende nicht lesbar».

Quelle: Referenzregel Seite 5, Feldbezeichnung, Eingabetermin.

**R5 Referenz nicht fertiggestellt.** Liegt das gelesene Bauende nach dem Eingabetermin, ist die Referenz nicht fertiggestellt. Gilt in beiden Varianten.
Quelle: «fertiggestelltes Bauwerk» in der Referenzregel.

**R6 Telefonnummer.** Ein Feld mit «Telefon» in der Bezeichnung (auch «Mobiltelefon» und «Auskunftsperson … mit Telefon») muss eine Schweizer Nummer enthalten: 0 und 9 Ziffern oder +41 und 9 Ziffern. Bei der Auskunftsperson genügt es, wenn eine solche Nummer im Text vorkommt.
Quelle: Feldbezeichnungen.

**R7 E-Mail.** Ein Feld «E-Mail» muss eine gültige Adresse enthalten (Text, @, Domain mit Punkt).
Quelle: Feldbezeichnung.

**R8 UID-Nummer.** Das Feld «UID-Nummer» muss die Form CHE-123.456.789 haben. Die Prüfziffer wird nicht geprüft.
Quelle: Feldbezeichnung.

**R9 Zahl erwartet.** Diese Felder müssen eine Zahl enthalten:
- «Total Mitarbeitende» und die Zeilen «davon …»: ganze Zahlen
- «Gründungsjahr»: vier Ziffern, nicht nach dem Eingabetermin
- «Deckung …» (mit «CHF» davor) und «Baukosten BKP 1 bis 9»: ein Betrag

Hochkommas, Leerzeichen, «CHF» und «Mio.» sind erlaubt.
Quelle: Feldbezeichnungen.

**R10 Summe Personal.** Die Zeilen «davon …» sind Teilmengen des Totals.
- Ihre Summe ist grösser als das Total: Fehler.
- Ihre Summe ist kleiner als das Total: Hinweis. Ob die Teilzahlen das Total ganz ergeben müssen, sagt das Formular nicht.

Quelle: Bezeichnungen «Total Mitarbeitende» und «davon …».

**R11 Nicht bewertbare Angabe zur Bauleitung.** In den Feldern unter «Bauleitung» und «Stellvertretung Bauleitung» wird nach den Beispielen der Fussnote *** gesucht: «später festgelegt» und «Absprache». Ein Treffer wird gemeldet.
Quelle: Fussnote ***, nur deren Wortlaut.

## Was die Regeln bewusst nicht tun

- keine Prüfung, ob ein Name eine Person ist
- keine Prüfung von Text gegen Text, also kein Abgleich von Objekt und Besonderheiten, keine Ähnlichkeit, keine Verweise wie «siehe …»
- kein Abgleich zwischen mehreren Dokumenten
- kein Lesen von PDFs ohne Felder

Diese Lücken sind gewollt. Sie zeigen im Vergleich, was nur der Agent findet.
