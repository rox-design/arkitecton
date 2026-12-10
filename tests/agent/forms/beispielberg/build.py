"""Builds the fictitious test forms «Selbstdeklaration Gemeinde Beispielberg» (agent sandbox, step 4).

Everything here is invented: authority, project, offices, people, numbers. Nothing is taken from real
submissions, not even wording. The structure (cover page of the authority, consent page, company,
people, references) follows the usual Swiss pre-qualification forms.

Three kinds of fields, on purpose, because real templates mix them:
  - company block: Word content controls (plain text)
  - people block: legacy form fields (FORMTEXT)
  - references: no fields at all, only empty table cells with a line
The cover page contains a drop-down of the authority that was never set and still shows «bitte auswählen».
That is text of the authority, not a gap of the office.

Two variants of the reference rule: «5jahre» (completed within five years before the deadline) and
«ausgefuehrt» (completed, no time limit).

Run:  python3 tests/agent/forms/beispielberg/build.py
Writes the empty forms, the filled forms with planted errors (for the check task) and the flat partner PDF.
"""
import copy, json, os, sys
from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.text import WD_BREAK
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Cm, Pt, RGBColor

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_EMPTY = HERE
OUT_CHECK = os.path.join(HERE, "pruefen")

DEADLINE_TXT = "Freitag, 26. Februar 2027, 16.00 Uhr"
RULE_TXT = {
    "5jahre": "Als Referenz gilt ein fertiggestelltes Bauwerk, das mit der ausgeschriebenen Aufgabe vergleichbar ist "
              "und dessen Bauende höchstens fünf Jahre vor dem Eingabetermin liegt. Eine Dokumentation pro Objekt ist beizulegen.",
    "ausgefuehrt": "Als Referenz gilt ein fertiggestelltes Bauwerk, das mit der ausgeschriebenen Aufgabe vergleichbar ist. "
                   "Eine Dokumentation pro Objekt ist beizulegen.",
}
GREY = "808080"

# ---------- field builders ----------

def _p(cell):
    return cell.paragraphs[0]

def sdt_text(par, value=None):
    """Plain text content control. Empty: placeholder in grey, like Word shows it."""
    if value:
        content = f'<w:r><w:t xml:space="preserve">{esc(value)}</w:t></w:r>'
        pr = "<w:text/>"
    else:
        content = f'<w:r><w:rPr><w:color w:val="{GREY}"/></w:rPr><w:t>Hier Text eingeben.</w:t></w:r>'
        pr = "<w:showingPlcHdr/><w:text/>"
    par._p.append(parse_xml(f'<w:sdt {nsdecls("w")}><w:sdtPr>{pr}</w:sdtPr><w:sdtContent>{content}</w:sdtContent></w:sdt>'))

def sdt_dropdown_unset(par):
    """Drop-down of the authority, never set: shows «bitte auswählen»."""
    items = "".join(f'<w:listItem w:displayText="{t}" w:value="{t}"/>' for t in
                    ("Eingabetermin der Bewerbungen", "Eingabetermin der Angebote", "Eingabetermin der Unterlagen"))
    par._p.append(parse_xml(
        f'<w:sdt {nsdecls("w")}><w:sdtPr><w:showingPlcHdr/><w:dropDownList>{items}</w:dropDownList></w:sdtPr>'
        f'<w:sdtContent><w:r><w:rPr><w:b/><w:sz w:val="16"/></w:rPr><w:t>bitte auswählen</w:t></w:r></w:sdtContent></w:sdt>'))

_ff = [0]
def formtext(par, value=None):
    """Legacy Word form field (FORMTEXT). Empty: five en spaces, as Word writes it."""
    _ff[0] += 1
    shown = esc(value) if value else " " * 5
    xml = (f'<w:r {nsdecls("w")}><w:fldChar w:fldCharType="begin"><w:ffData><w:name w:val="Text{_ff[0]}"/><w:enabled/>'
           f'<w:calcOnExit w:val="0"/><w:textInput/></w:ffData></w:fldChar></w:r>')
    par._p.append(parse_xml(xml))
    par._p.append(parse_xml(f'<w:r {nsdecls("w")}><w:instrText xml:space="preserve"> FORMTEXT </w:instrText></w:r>'))
    par._p.append(parse_xml(f'<w:r {nsdecls("w")}><w:fldChar w:fldCharType="separate"/></w:r>'))
    par._p.append(parse_xml(f'<w:r {nsdecls("w")}><w:t xml:space="preserve">{shown}</w:t></w:r>'))
    par._p.append(parse_xml(f'<w:r {nsdecls("w")}><w:fldChar w:fldCharType="end"/></w:r>'))

def line(cell, value=None):
    """No field: an empty cell with a line underneath, like a printed form."""
    tcPr = cell._tc.get_or_add_tcPr()
    tcPr.append(parse_xml(f'<w:tcBorders {nsdecls("w")}><w:bottom w:val="single" w:sz="4" w:color="999999"/></w:tcBorders>'))
    if value:
        for i, part in enumerate(str(value).split("\n")):
            par = cell.paragraphs[0] if i == 0 else cell.add_paragraph()
            par.add_run(part)

def esc(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

# ---------- layout helpers ----------

def setup(doc):
    s = doc.sections[0]
    s.page_height, s.page_width = Cm(29.7), Cm(21.0)
    s.left_margin = s.right_margin = Cm(2.2)
    s.top_margin, s.bottom_margin = Cm(1.8), Cm(1.8)
    st = doc.styles["Normal"]
    st.font.name = "Arial"; st.font.size = Pt(9.5)
    st.element.rPr.rFonts.set(qn("w:eastAsia"), "Arial")
    st.paragraph_format.space_after = Pt(2)

def header(doc, page, total):
    t = doc.add_table(rows=1, cols=2)
    a, b = t.rows[0].cells
    r = a.paragraphs[0].add_run("Gemeinde Beispielberg\n"); r.bold = True; r.font.size = Pt(11)
    a.paragraphs[0].add_run("Hochbauamt").font.size = Pt(10)
    b.paragraphs[0].add_run(f"Seite {page}/{total}").font.size = Pt(8)
    b.paragraphs[0].alignment = 2
    doc.add_paragraph()

def h(doc, text, size=11):
    r = doc.add_paragraph().add_run(text); r.bold = True; r.font.size = Pt(size)

def table(doc, rows, widths=(4.2, 4.0, 8.4)):
    t = doc.add_table(rows=0, cols=len(widths))
    for row in rows:
        cells = t.add_row().cells
        for i, w in enumerate(widths):
            cells[i].width = Cm(w)
        yield cells

def page_break(doc):
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)

# ---------- the form ----------

COMPANY = [  # (group, label, key, optional)
    ("Firma", "Firmenname (wie im UID-Register)", "firma_name", False),
    ("", "Zusatz, Titel", "firma_titel", True),
    ("", "UID-Nummer", "firma_uid", False),
    ("Adresse", "Strasse und Nr.", "firma_strasse", False),
    ("", "PLZ und Ort", "firma_ort", False),
    ("Erreichbarkeit", "Telefon", "firma_tel", False),
    ("", "Mobiltelefon (falls vorhanden)", "firma_mobil", True),
    ("", "E-Mail", "firma_mail", False),
    ("Tätigkeit", "Schwerpunkte des Büros", "firma_schwerpunkte", False),
    ("", "Rechtsform", "firma_rechtsform", False),
    ("", "Gründungsjahr", "firma_gruendung", False),
    ("", "Mitglied in Verbänden", "firma_verbaende", False),
    ("Personal *", "Total Mitarbeitende", "ma_total", False),
    ("", "davon Planung und Bauleitung", "ma_planung", False),
    ("", "davon Administration", "ma_admin", False),
    ("", "davon Praktikum", "ma_praktikum", True),
    ("", "davon Lernende ****", "ma_lernende", True),
    ("Haftpflicht", "Versicherungsgesellschaft", "hp_versicherer", False),
    ("", "Deckung Sachschäden", "hp_sach", False),
    ("", "Deckung Personenschäden", "hp_person", False),
]
ROLES = [  # (role, key)
    ("Projektleitung Architektur", "pl"),
    ("Stellvertretung Projektleitung", "stv"),
    ("Bauleitung ***", "bl"),
    ("Stellvertretung Bauleitung", "stvbl"),
]
ROLE_FIELDS = [("Name", "name"), ("Ausbildung", "ausbildung"), ("Referenzen in dieser Rolle", "refs")]
REF_SLOTS = [("Referenz 1 (Architektur)", "r1"), ("Referenz 2 (Architektur und Bauleitung)", "r2"), ("Referenz 3 (Bauleitung, nur bei separatem Büro)", "r3")]
REF_FIELDS = [
    ("Objekt", "objekt"), ("Art des Eingriffs (Neubau, Umbau, Instandsetzung …)", "art"), ("Ort", "ort"),
    ("Baujahr (Baubeginn bis Bauende)", "baujahr"), ("Baukosten BKP 1 bis 9", "kosten"), ("Bauherrschaft", "bauherrschaft"),
    ("Auskunftsperson der Bauherrschaft mit Telefon", "auskunft"), ("Federführung Planung", "ff_planung"),
    ("Federführung Bauleitung", "ff_bauleitung"), ("Besonderheiten, Bezug zur Aufgabe", "bemerkung"),
]

def build(variant, v=None, title_note=""):
    """variant: '5jahre' or 'ausgefuehrt'. v: dict of values for the filled version (None = empty form)."""
    v = v or {}
    _ff[0] = 0
    doc = Document(); setup(doc)
    total = 5

    # page 1: authority
    header(doc, 1, total)
    rows = [
        ("Selbstdeklaration", "Selektives Verfahren, Architektur und Bauleitung"),
        ("Verfahren", "Präqualifikation (erste Stufe)"),
        ("Bauvorhaben", "BSP-27-03 Schulhaus Beispielhalde\nBeispielweg 4, 9999 Beispielberg\nInstandsetzung"),
        ("Leistung", "BKP 291 Architektur\nBKP 291 Bauleitung"),
        ("@dropdown", f"{DEADLINE_TXT}\nMassgebend ist der Eingang beim Hochbauamt, nicht der Poststempel.\n"
                      "Zustellung an: Gemeinde Beispielberg, Hochbauamt, Musterstrasse 1, 9999 Beispielberg,\n"
                      "Vermerk «BSP-27-03 Beispielhalde»."),
        ("Teams", "Jede Firma eines Teams und jede beigezogene Firma reicht eine eigene Selbstdeklaration ein."),
        ("Ausschluss", "Nicht berücksichtigt werden Selbstdeklarationen, die zu spät eingehen, unvollständig sind, "
                       "nicht von Hand unterschrieben sind oder bei denen Beilagen fehlen."),
        ("Gerichtsstand", "Beispielberg"),
    ]
    for cells, (a, b) in zip(table(doc, rows, (4.5, 12.1)), rows):
        if a == "@dropdown":
            sdt_dropdown_unset(_p(cells[0]))
        else:
            r = _p(cells[0]).add_run(a); r.bold = True; r.font.size = Pt(8.5)
        for i, part in enumerate(b.split("\n")):
            par = _p(cells[1]) if i == 0 else cells[1].add_paragraph()
            run = par.add_run(part)
            if a == "@dropdown" and i == 0: run.bold = True
    doc.add_paragraph()
    sig = list(table(doc, [0], (4.5, 12.1)))[0]
    _p(sig[0]).add_run("Ort und Datum").bold = True
    sig[0].add_paragraph(); sdt_text(sig[0].add_paragraph(), v.get("ort_datum"))
    _p(sig[1]).add_run("Firma, Stempel und Unterschrift von Hand").bold = True
    for _ in range(4): sig[1].add_paragraph()
    if title_note:
        doc.add_paragraph().add_run(title_note).italic = True
    page_break(doc)

    # page 2: consent (voluntary)
    header(doc, 2, total)
    h(doc, "Einverständnis zur Veröffentlichung (freiwillig)")
    doc.add_paragraph("Die Gemeinde Beispielberg möchte die Beiträge der zweiten Stufe im Schlussbericht zeigen und eine Woche lang im "
                      "Gemeindehaus ausstellen. Wer hier unterschreibt, ist damit einverstanden, ohne Entschädigung.")
    doc.add_paragraph("Wer nicht unterschreibt, wird dadurch weder ausgeschlossen noch schlechter bewertet.")
    sig2 = list(table(doc, [0], (4.5, 12.1)))[0]
    _p(sig2[0]).add_run("Ort und Datum").bold = True
    sig2[0].add_paragraph(); sdt_text(sig2[0].add_paragraph(), v.get("ort_datum_2"))
    _p(sig2[1]).add_run("Firma, Stempel und Unterschrift").bold = True
    for _ in range(4): sig2[1].add_paragraph()
    page_break(doc)

    # page 3: company (content controls)
    header(doc, 3, total)
    h(doc, "Angaben zur Firma")
    for cells, (g, lab, key, opt) in zip(table(doc, COMPANY), COMPANY):
        if g: _p(cells[0]).add_run(g).bold = True
        _p(cells[1]).add_run(lab).font.size = Pt(8.5)
        par = _p(cells[2])
        if key in ("hp_sach", "hp_person"): par.add_run("CHF ")
        sdt_text(par, v.get(key))
    doc.add_paragraph()
    foot = doc.add_paragraph(); foot.paragraph_format.space_before = Pt(6)
    foot.add_run("* Die Firma sorgt für gleichen Lohn für Frau und Mann bei gleichwertiger Arbeit und legt die Zahlen auf Verlangen offen.\n"
                 "**** Nur Lernende in einer beruflichen Grundbildung, keine Praktikumsstellen.").font.size = Pt(7.5)
    page_break(doc)

    # page 4: people (legacy form fields)
    header(doc, 4, total)
    h(doc, "Vorgesehene Personen für dieses Projekt **")
    rows = [(r, f) for r in ROLES for f in ROLE_FIELDS]
    for cells, ((rlab, rkey), (flab, fkey)) in zip(table(doc, rows), rows):
        if fkey == "name": _p(cells[0]).add_run(rlab).bold = True
        _p(cells[1]).add_run(flab).font.size = Pt(8.5)
        line(cells[2]); formtext(_p(cells[2]), v.get(f"{rkey}_{fkey}"))
    wb = list(table(doc, [0]))[0]
    _p(wb[0]).add_run("Weitere Beteiligte").bold = True
    line(wb[2]); formtext(_p(wb[2]), v.get("weitere"))
    doc.add_paragraph()
    doc.add_paragraph().add_run(
        "** Wechsel von Personen nach der Präqualifikation nur mit gleichwertiger Qualifikation und nach Absprache mit der Gemeinde.\n"
        "*** Die Angaben zur Bauleitung sind Pflicht. Hinweise wie «wird später festgelegt» oder «nach Absprache» werden nicht bewertet."
    ).font.size = Pt(7.5)
    page_break(doc)

    # page 5: references (no fields)
    header(doc, 5, total)
    h(doc, "Angaben zu den Referenzen")
    doc.add_paragraph(RULE_TXT[variant]).runs[0].bold = True
    for slot_lab, sk in REF_SLOTS:
        doc.add_paragraph().add_run(slot_lab).bold = True
        for cells, (flab, fkey) in zip(table(doc, REF_FIELDS, (6.3, 10.3)), REF_FIELDS):
            _p(cells[0]).add_run(flab).font.size = Pt(8.5)
            line(cells[1], v.get(f"{sk}_{fkey}"))
    doc.add_paragraph().add_run("Wer eine Auskunftsperson nennt, erlaubt der Gemeinde, bei ihr Auskünfte einzuholen.").font.size = Pt(7.5)
    clear_props(doc)
    return doc


def clear_props(doc):
    """No hints in the document properties (title, author, comments, ...)."""
    cp = doc.core_properties
    for k in ("title", "subject", "author", "keywords", "comments", "last_modified_by", "category", "content_status", "identifier", "language", "version"):
        setattr(cp, k, "")
    cp.revision = 1


# ---------- planted errors: values of the filled forms for the check task ----------

def load_json(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        return json.load(f)

def flat_partner_pdf(path, data):
    """Partner self-declaration as a flat PDF: only drawn text and lines, no form fields."""
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    c = canvas.Canvas(path, pagesize=A4)
    for setter in (c.setTitle, c.setAuthor, c.setSubject, c.setCreator, c.setKeywords):
        setter("")
    c._doc.info.producer = ""
    W, H = A4
    def head(n):
        c.setFont("Helvetica-Bold", 11); c.drawString(62, H - 60, "Gemeinde Beispielberg")
        c.setFont("Helvetica", 10); c.drawString(62, H - 74, "Hochbauamt")
        c.setFont("Helvetica", 8); c.drawRightString(W - 62, H - 60, f"Seite {n}/3")
    def rows(y, items, x1=62, x2=250):
        for lab, val in items:
            c.setFont("Helvetica", 8.5); c.drawString(x1, y, lab)
            c.setLineWidth(0.4); c.line(x2, y - 3, W - 62, y - 3)
            if val:
                c.setFont("Helvetica", 9.5)
                for i, part in enumerate(str(val).split("\n")):
                    c.drawString(x2 + 2, y - i * 12, part)
                y -= 12 * (len(str(val).split("\n")) - 1)
            y -= 17
        return y
    p = data
    head(1)
    c.setFont("Helvetica-Bold", 12); c.drawString(62, H - 120, "Selbstdeklaration Bauleitung")
    c.setFont("Helvetica", 9); c.drawString(62, H - 136, "Nur ausfüllen, wenn die Bauleitung ein separates Büro übernimmt.")
    y = rows(H - 170, [("Bauvorhaben", "BSP-27-03 Schulhaus Beispielhalde, Instandsetzung"), ("Leistung", "BKP 291 Bauleitung"),
                       ("Eingabetermin", DEADLINE_TXT)])
    y = rows(y - 20, [("Ort und Datum", p["ort_datum"]), ("Firma, Stempel und Unterschrift von Hand", p["unterschrift"])])
    c.showPage(); head(2)
    c.setFont("Helvetica-Bold", 11); c.drawString(62, H - 110, "Angaben zur Firma")
    y = rows(H - 135, [(l, p["firma"].get(k, "")) for l, k in (
        ("Firmenname", "name"), ("Strasse und Nr.", "strasse"), ("PLZ und Ort", "ort"), ("Telefon", "tel"), ("E-Mail", "mail"),
        ("Rechtsform", "rechtsform"), ("Gründungsjahr", "gruendung"), ("Total Mitarbeitende", "ma_total"),
        ("davon Planung und Bauleitung", "ma_planung"), ("davon Administration", "ma_admin"),
        ("Versicherungsgesellschaft", "hp_versicherer"), ("Deckung Sachschäden CHF", "hp_sach"), ("Deckung Personenschäden CHF", "hp_person"))])
    c.setFont("Helvetica-Bold", 11); c.drawString(62, y - 15, "Vorgesehene Personen")
    y = rows(y - 40, [(l, p["personen"].get(k, "")) for l, k in (
        ("Bauleitung: Name", "bl_name"), ("Bauleitung: Ausbildung", "bl_ausbildung"), ("Bauleitung: Referenzen in dieser Rolle", "bl_refs"),
        ("Stellvertretung: Name", "stv_name"), ("Stellvertretung: Ausbildung", "stv_ausbildung"))])
    c.showPage(); head(3)
    c.setFont("Helvetica-Bold", 11); c.drawString(62, H - 110, "Angaben zur Referenz")
    c.setFont("Helvetica", 8.5)
    c.drawString(62, H - 126, RULE_TXT["5jahre"][:118]); c.drawString(62, H - 137, RULE_TXT["5jahre"][118:])
    rows(H - 165, [(l, p["referenz"].get(k, "")) for l, k in REF_FIELDS], x2=285)
    c.showPage(); c.save()


def main():
    os.makedirs(OUT_CHECK, exist_ok=True)
    for variant in ("5jahre", "ausgefuehrt"):
        build(variant).save(os.path.join(OUT_EMPTY, f"Beispielberg Selbstdeklaration leer ({variant}).docx"))
    filled = load_json("pruefen-werte.json")
    for office, spec in filled["offices"].items():
        doc = build(spec["variant"], spec["values"])
        doc.save(os.path.join(OUT_CHECK, f"Beispielberg Selbstdeklaration Testbuero {office} ausgefuellt.docx"))
    flat_partner_pdf(os.path.join(OUT_CHECK, "Beispielberg Selbstdeklaration Partner Beispiel Bauleitung (flach).pdf"), filled["partner"])
    print("ok")

if __name__ == "__main__":
    main()
