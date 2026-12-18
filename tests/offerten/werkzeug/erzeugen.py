"""Erzeugt die erfundenen Testofferten in tests/offerten/ (keine echten Dokumente, keine echten Firmen).
Jede Offerte deckt einen schwierigen Fall ab. Die korrekten Werte stehen nicht hier: Rox füllt sie in den Vorlagen aus.
Aufruf im Repo: python3 tests/offerten/werkzeug/erzeugen.py"""
import os, subprocess, tempfile
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(HERE)
pdfmetrics.registerFont(TTFont("S", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("B", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))
W, H = A4
NNBSP = "\u202F"  # schmales geschütztes Leerzeichen
NBSP = "\u00A0"


def chf(x, sep="'", dec=".", strich=False):
    """12500 -> 12'500.00, mit sep=' ' und strich=True -> 12 500.–"""
    s = f"{x:,.2f}"
    ganz, rp = s.split(".")
    ganz = ganz.replace(",", sep)
    if strich and rp == "00":
        return ganz + dec + "–"
    return ganz + dec + rp


def kopf(c, firma, zeilen, datum, nr, titel):
    c.setFont("B", 13); c.drawString(50, H - 60, firma)
    c.setFont("S", 8.5)
    for i, z in enumerate(zeilen):
        c.drawString(50, H - 74 - i * 11, z)
    c.setFont("S", 9)
    c.drawString(330, H - 140, "Architekturbüro Beispiel GmbH")
    c.drawString(330, H - 151, "Planweg 3")
    c.drawString(330, H - 162, "9990 Musterhausen")
    c.drawString(50, H - 200, datum)
    c.setFont("B", 12); c.drawString(50, H - 225, f"Offerte Nr. {nr}")
    c.setFont("S", 9.5); c.drawString(50, H - 240, titel)


def tabelle(c, y, pos, sep="'", strich=False, einheit=True):
    c.setFont("B", 8.5)
    c.drawString(50, y, "Pos."); c.drawString(85, y, "Beschrieb"); c.drawRightString(365, y, "Menge")
    if einheit:
        c.drawString(380, y, "Einh.")
    c.drawRightString(485, y, "EP CHF"); c.drawRightString(545, y, "Betrag CHF")
    c.line(50, y - 4, 545, y - 4)
    y -= 18
    c.setFont("S", 8.5)
    for p, txt, m, e, ep in pos:
        c.drawString(50, y, p); c.drawString(85, y, txt)
        c.drawRightString(365, y, f"{m:g}")
        if einheit:
            c.drawString(380, y, e)
        c.drawRightString(485, y, chf(ep, sep, strich=strich))
        c.drawRightString(545, y, chf(m * ep, sep, strich=strich))
        y -= 14
    return y


def zeile(c, y, label, betrag, fett=False, versatz=0.0, x_label=300):
    c.setFont("B" if fett else "S", 9)
    c.drawString(x_label, y, label)
    c.drawRightString(545, y - versatz, betrag)


def fuss(c, text):
    c.setFont("S", 7.5)
    for i, t in enumerate(text):
        c.drawString(50, 60 - i * 10, t)


def r05(x):
    return round(x * 20) / 20


# ---------- o01: einfacher Aufbau, Skonto in % ----------
def o01(path):
    c = canvas.Canvas(path, pagesize=A4)
    kopf(c, "Schreinerei Tannholz AG", ["Holzgasse 12, 9991 Musterdorf", "Tel. 099 111 22 33 · info@tannholz.example", "MWST-Nr. CHE-999.111.222 MWST"],
         "Musterdorf, 14. Oktober 2026", "4412", "BKP 273 Schreinerarbeiten · Neubau Wohnhaus Seeblick")
    pos = [("1.1", "Innentüren Eiche furniert", 9, "Stk", 1180.0), ("1.2", "Zargen und Beschläge", 9, "Stk", 240.0),
           ("2.1", "Einbauschrank Garderobe", 1, "Stk", 4350.0), ("2.2", "Fenstersimse innen", 14, "m", 96.5)]
    y = tabelle(c, H - 275, pos)
    tot = sum(m * ep for *_, m, e, ep in [(p[0], p[1], p[2], p[3], p[4]) for p in pos])
    mw = r05(tot * 0.081)
    y -= 10; c.line(300, y + 8, 545, y + 8)
    zeile(c, y, "Total exkl. MWST", chf(tot)); y -= 14
    zeile(c, y, "MWST 8.1 %", chf(mw)); y -= 14
    zeile(c, y, "Total inkl. MWST", chf(tot + mw), fett=True); y -= 30
    c.setFont("S", 8.5)
    c.drawString(50, y, "Zahlungsbedingungen: 30 Tage netto, 2 % Skonto innert 10 Tagen.")
    c.drawString(50, y - 12, "Gültigkeit der Offerte: 3 Monate.")
    fuss(c, ["Schreinerei Tannholz AG · IBAN CH00 0000 0000 0000 0000 0"])
    c.save()


# ---------- o02: mehrere Totale, Betrag etwas tiefer als die Bezeichnung ----------
def o02(path):
    c = canvas.Canvas(path, pagesize=A4)
    kopf(c, "Muster Gipser GmbH", ["Kalkweg 4", "9992 Musterhausen", "T 099 222 33 44"],
         "Datum: 03.11.2026", "2026-118", "BKP 271 Gipserarbeiten · Umbau Schulhaus Mitte")
    pos = [("10", "Grundputz Wände", 420, "m2", 28.4), ("20", "Abrieb 1.5 mm", 420, "m2", 19.8),
           ("30", "Deckenputz", 185, "m2", 34.0), ("40", "Kantenschutz", 260, "m", 7.5)]
    y = tabelle(c, H - 275, pos)
    zt = sum(p[2] * p[4] for p in pos)
    rab = r05(zt * 0.05)
    nr = zt - rab
    mw = r05(nr * 0.081)
    y -= 10
    # Betrag 1.5 Punkte tiefer als die Bezeichnung, wie bei vielen Offertprogrammen
    zeile(c, y, "Zwischentotal", chf(zt), versatz=1.5); y -= 14
    zeile(c, y, "Rabatt 5 %", "-" + chf(rab), versatz=1.5); y -= 14
    zeile(c, y, "Total nach Rabatt exkl. MWST", chf(nr), versatz=1.5); y -= 14
    zeile(c, y, "MWST 8.1 %", chf(mw), versatz=1.5); y -= 14
    zeile(c, y, "Total inkl. MWST", chf(nr + mw), fett=True, versatz=1.5); y -= 30
    c.setFont("S", 8.5); c.drawString(50, y, "Zahlung: 30 Tage netto. Kein Skonto.")
    c.save()


# ---------- o03: Rabatt, Skonto und allgemeiner Abzug in CHF ----------
def o03(path):
    c = canvas.Canvas(path, pagesize=A4)
    kopf(c, "Elektro Funke AG", ["Stromstrasse 8 · 9993 Musterberg", "Telefon 099 333 44 55", "CHE-999.333.444 MWST"],
         "Musterberg, 2026-11-20", "E-77031", "BKP 232 Starkstrominstallationen · MFH Am Bach")
    pos = [("232.1", "Hauptverteilung", 1, "psch", 6800.0), ("232.2", "Unterverteilungen", 6, "Stk", 1450.0),
           ("232.3", "Installationen Wohnungen", 6, "Whg", 5200.0), ("232.4", "Allgemeinräume", 1, "psch", 3900.0)]
    y = tabelle(c, H - 275, pos)
    br = sum(p[2] * p[4] for p in pos)
    rab, sko, abz = 1200.0, 350.0, 500.0
    net = br - rab - sko - abz
    mw = r05(net * 0.081)
    y -= 10
    zeile(c, y, "Bruttobetrag exkl. MWST", chf(br)); y -= 14
    zeile(c, y, "Rabatt", "CHF -" + chf(rab)); y -= 14
    zeile(c, y, "Skonto", "CHF -" + chf(sko)); y -= 14
    zeile(c, y, "Allgemeiner Abzug", "CHF -" + chf(abz)); y -= 14
    zeile(c, y, "Nettobetrag exkl. MWST", chf(net)); y -= 14
    zeile(c, y, "MWST 8.1 %", chf(mw)); y -= 14
    zeile(c, y, "Total inkl. MWST", "CHF " + chf(net + mw), fett=True)
    c.save()


# ---------- o04: Tabelle über zwei Seiten mit Übertrag ----------
def o04(path):
    c = canvas.Canvas(path, pagesize=A4)
    kopf(c, "Sanitär Quellmann AG", ["Röhrenweg 21, 9994 Musterwil", "Tel 099 444 55 66"],
         "Musterwil, 27.10.2026", "S-2026-0412", "BKP 251 Sanitärapparate · Neubau Pflegeheim Sonnhalde")
    items = [(f"251.{i:02d}", t, m, e, ep) for i, (t, m, e, ep) in enumerate([
        ("WC wandhängend", 24, "Stk", 640.0), ("Waschtisch 60 cm", 24, "Stk", 410.0), ("Armatur Waschtisch", 24, "Stk", 285.0),
        ("Duschwanne bodeneben", 22, "Stk", 980.0), ("Duschrinne 80 cm", 22, "Stk", 355.0), ("Brausegarnitur", 22, "Stk", 310.0),
        ("Spiegelschrank", 24, "Stk", 520.0), ("Haltegriff 60 cm", 48, "Stk", 95.0), ("Klappsitz Dusche", 22, "Stk", 240.0),
        ("Ausgussbecken", 3, "Stk", 760.0), ("Waschtrog Technik", 2, "Stk", 690.0), ("Montage WC", 24, "Stk", 120.0),
        ("Montage Waschtisch", 24, "Stk", 95.0), ("Montage Dusche", 22, "Stk", 180.0), ("Silikonfugen", 1, "psch", 1850.0),
        ("Küchenspüle Personal", 2, "Stk", 520.0), ("Armatur Küche", 2, "Stk", 340.0), ("Boiler 120 l", 1, "Stk", 2650.0),
        ("Spülmaschinenanschluss", 2, "Stk", 85.0), ("Aussenwasserhahn", 4, "Stk", 210.0), ("Prüfung und Abnahme", 1, "psch", 950.0),
        ("Reinigung", 1, "psch", 600.0), ("Schutzabdeckungen", 1, "psch", 420.0), ("Kleinmaterial", 1, "psch", 780.0),
    ], start=1)]
    y = H - 275
    c.setFont("B", 8.5); c.drawString(50, y, "Pos."); c.drawString(85, y, "Beschrieb"); c.drawRightString(545, y, "Betrag CHF")
    c.line(50, y - 4, 545, y - 4); y -= 18
    run = 0.0
    c.setFont("S", 8.5)
    for k, (p, t, m, e, ep) in enumerate(items):
        if k == 16:
            c.setFont("B", 8.5); c.drawString(300, y - 6, "Übertrag"); c.drawRightString(545, y - 6, chf(run))
            c.setFont("S", 7.5); c.drawString(50, 40, "Seite 1 von 2")
            c.showPage()
            c.setFont("S", 8.5); c.drawString(50, H - 50, "Sanitär Quellmann AG · Offerte S-2026-0412")
            y = H - 80
            c.setFont("B", 8.5); c.drawString(300, y, "Übertrag"); c.drawRightString(545, y, chf(run)); y -= 20
            c.setFont("S", 8.5)
        c.drawString(50, y, p); c.drawString(85, y, f"{t}, {m:g} {e} à {chf(ep)}")
        c.drawRightString(545, y, chf(m * ep)); run += m * ep; y -= 14
    rab = r05(run * 0.03); net = run - rab; mw = r05(net * 0.081)
    y -= 10
    zeile(c, y, "Total Positionen exkl. MWST", chf(run)); y -= 14
    zeile(c, y, "3 % Rabatt", "-" + chf(rab)); y -= 14
    zeile(c, y, "Total exkl. MWST", chf(net)); y -= 14
    zeile(c, y, "MWST 8.1 %", chf(mw)); y -= 14
    zeile(c, y, "Total inkl. MWST", chf(net + mw), fett=True); y -= 28
    c.setFont("S", 8.5); c.drawString(50, y, "Skonto 2 % bei Zahlung innert 10 Tagen, sonst 30 Tage netto.")
    c.setFont("S", 7.5); c.drawString(50, 40, "Seite 2 von 2")
    c.save()


# ---------- o05: gescanntes PDF (nur Bild, kein Text) ----------
def o05(path):
    with tempfile.TemporaryDirectory() as td:
        src = os.path.join(td, "vorlage.pdf")
        c = canvas.Canvas(src, pagesize=A4)
        kopf(c, "Malerei Farbtupfer GmbH", ["Pinselgasse 2, 9995 Musterstadt", "Tel. 099 555 66 77"],
             "Musterstadt, 9. November 2026", "M-3360", "BKP 285 Innere Malerarbeiten · Sanierung MFH Lindenhof")
        pos = [("1", "Wände Dispersion 2x", 1240, "m2", 14.5), ("2", "Decken Dispersion 2x", 610, "m2", 16.0),
               ("3", "Türen lackieren", 32, "Stk", 165.0), ("4", "Abdecken und Schützen", 1, "psch", 1450.0)]
        y = tabelle(c, H - 275, pos)
        tot = sum(p[2] * p[4] for p in pos); mw = r05(tot * 0.081)
        y -= 10
        zeile(c, y, "Total exkl. MWST", chf(tot)); y -= 14
        zeile(c, y, "MWST 8.1 %", chf(mw)); y -= 14
        zeile(c, y, "Total inkl. MWST", chf(tot + mw), fett=True); y -= 28
        c.setFont("S", 8.5); c.drawString(50, y, "Rabatt 2 % auf alle Positionen bei Auftrag bis 31.12.2026. Skonto 2 % innert 10 Tagen.")
        c.save()
        subprocess.run(["pdftoppm", "-r", "150", "-gray", "-png", src, os.path.join(td, "s")], check=True)
        import cv2, numpy as np
        img = cv2.imread(os.path.join(td, "s-1.png"), cv2.IMREAD_GRAYSCALE)
        h, w = img.shape
        M = cv2.getRotationMatrix2D((w / 2, h / 2), 0.8, 1.0)  # leicht schräg eingelegt
        img = cv2.warpAffine(img, M, (w, h), borderValue=235)
        rng = np.random.default_rng(7)
        noise = rng.integers(0, 18, img.shape, dtype=np.uint8)
        img = cv2.subtract(img, noise)
        jpg = os.path.join(td, "scan.jpg")
        cv2.imwrite(jpg, img, [cv2.IMWRITE_JPEG_QUALITY, 70])
        subprocess.run(["img2pdf", "--pagesize", "A4", "-o", path, jpg], check=True)


# ---------- o06: Zahlenformat 12 500.– und Menge ohne Einheitsspalte ----------
def o06(path):
    c = canvas.Canvas(path, pagesize=A4)
    kopf(c, "Bodenbau Muster AG", ["Parkettweg 5", "CH-9996 Musterau", "Tel. 099 666 77 88"],
         "Musterau, 5.12.26", "B 26 / 0907", "BKP 281 Bodenbeläge · Neubau Kindergarten Wiese")
    pos = [("1", "Parkett Eiche geklebt", 120, "", 85.0), ("2", "Sockelleisten", 210, "", 18.0),
           ("3", "Unterlagsboden schleifen", 120, "", 9.0), ("4", "Übergangsprofile", 12, "", 45.0)]
    sp = " "  # Tausendertrenner Leerzeichen
    y = tabelle(c, H - 275, pos, sep=NNBSP, strich=True, einheit=False)
    tot = sum(p[2] * p[4] for p in pos); rab = r05(tot * 0.03); net = tot - rab; mw = r05(net * 0.081)
    y -= 10
    zeile(c, y, "Offertsumme", "Fr. " + chf(tot, sp, strich=True)); y -= 14
    zeile(c, y, "3 % Rabatt", "Fr. " + chf(rab, sp, strich=True)); y -= 14
    zeile(c, y, "Offertsumme exkl. MWST", "Fr. " + chf(net, sp, strich=True)); y -= 14
    zeile(c, y, "MWST 8,1 %", "Fr. " + chf(mw, NBSP, strich=True)); y -= 14
    zeile(c, y, "Total inkl. MWST", "Fr. " + chf(net + mw, NBSP, strich=True), fett=True); y -= 28
    c.setFont("S", 8.5); c.drawString(50, y, "Zahlbar innert 30 Tagen rein netto.")
    c.save()


# ---------- o07: Totale nebeneinander auf einer Zeile ----------
def o07(path):
    c = canvas.Canvas(path, pagesize=A4)
    kopf(c, "Fenster Klarblick AG", ["Glasstrasse 30, 9997 Musterfeld", "Tel. 099 777 88 99"],
         "14.11.2026", "F-26-551", "BKP 221 Fenster aus Holz-Metall · Neubau Gewerbehaus Nord")
    pos = [("1", "Fenster 120 x 150", 18, "Stk", 1640.0), ("2", "Fenster 80 x 150", 12, "Stk", 1290.0),
           ("3", "Hebeschiebetür", 3, "Stk", 7850.0), ("4", "Montage", 1, "psch", 6400.0)]
    y = tabelle(c, H - 275, pos)
    tot = sum(p[2] * p[4] for p in pos); mw = r05(tot * 0.081)
    y -= 24
    c.setFont("B", 8.5)
    c.drawString(50, y, "Total exkl. MWST"); c.drawString(230, y, "MWST 8.1 %"); c.drawString(390, y, "Total inkl. MWST")
    y -= 13; c.setFont("S", 9.5)
    c.drawString(50, y, "CHF " + chf(tot)); c.drawString(230, y, "CHF " + chf(mw)); c.drawString(390, y, "CHF " + chf(tot + mw))
    y -= 30
    c.setFont("S", 8.5); c.drawString(50, y, "Konditionen: Skonto 1.5 % innert 14 Tagen. Preise fest bis Bauvollendung.")
    c.save()


# ---------- o08: deutsches Zahlenformat, allgemeiner Abzug in % ----------
def o08(path):
    c = canvas.Canvas(path, pagesize=A4)
    kopf(c, "Dachbau Grenzland GmbH", ["Ziegelstr. 3", "D-99999 Musterstadt", "Tel. +49 999 123456"],
         "Musterstadt, den 18.11.2026", "AN-2026-3021", "BKP 224 Bedachungsarbeiten · Ferienhaus Bergsicht")
    pos = [("01", "Dachlattung", 340, "m2", 22.0), ("02", "Unterdach", 340, "m2", 31.5),
           ("03", "Ziegeldeckung", 340, "m2", 58.0), ("04", "Spenglerarbeiten", 1, "psch", 4200.0)]
    y = tabelle(c, H - 275, pos, sep=".", )
    # deutsches Format: Tausenderpunkt, Dezimalkomma
    de = lambda x: chf(x, ".", ",")
    tot = sum(p[2] * p[4] for p in pos); rab = r05(tot * 0.04); sko = r05((tot - rab) * 0.02)
    abz = r05((tot - rab - sko) * 0.015); net = tot - rab - sko - abz; mw = r05(net * 0.081)
    y -= 10
    zeile(c, y, "Summe netto", de(tot)); y -= 14
    zeile(c, y, "abzgl. 4 % Rabatt", de(rab)); y -= 14
    zeile(c, y, "abzgl. 2 % Skonto", de(sko)); y -= 14
    zeile(c, y, "abzgl. allg. Abzug 1,5 %", de(abz)); y -= 14
    zeile(c, y, "Zwischensumme", de(net)); y -= 14
    zeile(c, y, "MWST 8,1 %", de(mw)); y -= 14
    zeile(c, y, "Gesamtbetrag", de(net + mw), fett=True)
    c.save()


ALLE = {"o01_einfach": o01, "o02_mehrere_totale": o02, "o03_abzuege_in_chf": o03, "o04_zwei_seiten": o04,
        "o05_gescannt": o05, "o06_zahlenformat_leerzeichen": o06, "o07_totale_nebeneinander": o07, "o08_deutsches_format": o08}

VORLAGE = """# Korrekte Werte für {pdf}
# Bitte nach dem Doppelpunkt eintragen. Beträge in CHF wie 12500.00 (ohne Tausendertrenner).
# «kein» eintragen, wenn es den Wert in der Offerte nicht gibt. Leer lassen = noch nicht ausgefüllt, wird nicht gezählt.
# Offertbetrag ohne MWST = so wie arkitecton ihn im Feld «Offertbetrag CHF, ohne MWST» erwartet.

Offertbetrag ohne MWST:
Rabatt Wert:
Rabatt Einheit (% oder CHF):
Skonto Wert:
Skonto Einheit (% oder CHF):
Allgemeiner Abzug Wert:
Allgemeiner Abzug Einheit (% oder CHF):
MWST-Betrag:
Total inkl. MWST:
Datum (TT.MM.JJJJ):
"""

if __name__ == "__main__":
    for name, fn in ALLE.items():
        fn(os.path.join(OUT, name + ".pdf"))
        v = os.path.join(OUT, name + ".werte.txt")
        if not os.path.exists(v):  # ausgefüllte Vorlagen nie überschreiben
            open(v, "w").write(VORLAGE.format(pdf=name + ".pdf"))
        print("erstellt:", name)
