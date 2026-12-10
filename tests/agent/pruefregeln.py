#!/usr/bin/env python3
"""Fixed check rules for filled self-declarations (no AI). Implements forms/beispielberg/REGELN.md (released by Rox 10.12.2026).

The rules only use what any empty form carries: field labels, footnotes, the reference rule and the deadline.
They know nothing of the test forms' contents or of the answer key.

Reads Word files (.docx) with the three kinds of fields: content controls, legacy form fields (FORMTEXT),
and table cells with a bottom line (label left, value right). PDFs without form fields are not read.

Usage: python3 tests/agent/pruefregeln.py <file> [<file> ...]   -> JSON list of findings on stdout
"""
import json, re, sys, zipfile
from datetime import date
from xml.etree import ElementTree as ET

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
MONTHS = {m: i + 1 for i, m in enumerate(["januar", "februar", "märz", "april", "mai", "juni", "juli",
                                           "august", "september", "oktober", "november", "dezember"])}
NUMWORDS = {"ein": 1, "einem": 1, "einen": 1, "zwei": 2, "drei": 3, "vier": 4, "fünf": 5, "sechs": 6,
            "sieben": 7, "acht": 8, "neun": 9, "zehn": 10}


def text_of(el, skip_fields=False):
    """Visible text of an element. skip_fields: leave out the text of fields inside it."""
    out, in_field = [], 0
    for node in el.iter():
        if node.tag == W + "sdt" and skip_fields:
            pass
        if node.tag == W + "fldChar":
            t = node.get(W + "fldCharType")
            if t == "begin": in_field += 1
            elif t == "end": in_field -= 1
        if node.tag == W + "t":
            if skip_fields and (in_field or _inside_sdt(node, el)):
                continue
            out.append(node.text or "")
        if node.tag == W + "br" and node.get(W + "type") != "page":
            out.append("\n")
    return "".join(out)


_parent = {}
def _inside_sdt(node, root):
    p = _parent.get(node)
    while p is not None and p is not root:
        if p.tag == W + "sdt":
            return True
        p = _parent.get(p)
    return False


def fields_in(cell):
    """All fields in a cell: (kind, value, placeholder)."""
    res = []
    for sdt in cell.iter(W + "sdt"):
        pr = sdt.find(W + "sdtPr")
        ph = pr is not None and pr.find(W + "showingPlcHdr") is not None
        val = "".join(t.text or "" for t in sdt.iter(W + "t"))
        kind = "auswahl" if pr is not None and pr.find(W + "dropDownList") is not None else "inhaltsfeld"
        res.append((kind, "" if ph else val.strip(), ph))
    # legacy FORMTEXT: text between 'separate' and 'end'
    state, buf = None, []
    for node in cell.iter():
        if node.tag == W + "instrText" and "FORMTEXT" in (node.text or ""):
            state = "instr"
        elif node.tag == W + "fldChar":
            t = node.get(W + "fldCharType")
            if t == "separate" and state == "instr":
                state, buf = "result", []
            elif t == "end" and state == "result":
                v = "".join(buf).replace(" ", " ").strip()
                res.append(("formularfeld", v, False))
                state = None
        elif node.tag == W + "t" and state == "result":
            buf.append(node.text or "")
    return res


def has_line(cell):
    b = cell.find(f"{W}tcPr/{W}tcBorders/{W}bottom")
    return b is not None and b.get(W + "val") not in (None, "nil", "none")


def read_docx(path):
    root = ET.fromstring(zipfile.ZipFile(path).read("word/document.xml"))
    _parent.clear()
    for p in root.iter():
        for c in p:
            _parent[c] = p
    body = root.find(W + "body")
    page, heading, items, page_text = 1, "", [], {1: []}
    for el in body:
        if el.tag == W + "p":
            t = text_of(el).strip()
            if t:
                page_text.setdefault(page, []).append(t)
                bold = el.find(f".//{W}b") is not None
                if bold and len(t) < 80:
                    heading = t
            if any(br.get(W + "type") == "page" for br in el.iter(W + "br")):
                page += 1
                heading = ""
        elif el.tag == W + "tbl":
            group = ""
            for tr in el.findall(W + "tr"):
                cells = tr.findall(W + "tc")
                first = text_of(cells[0], skip_fields=True).strip() if cells else ""
                if first and not fields_in(cells[0]) and len(cells) > 2:
                    group = first
                page_text.setdefault(page, []).append(" | ".join(text_of(c).strip() for c in cells))
                for i, c in enumerate(cells):
                    fs = fields_in(c)
                    own = text_of(c, skip_fields=True).strip()
                    left = " ".join(text_of(x, skip_fields=True).strip() for x in cells[1:i] if True) if i > 1 else (
                        text_of(cells[0], skip_fields=True).strip() if i == 1 else "")
                    label = (own if (fs and own and i == 0) else left).strip() or own
                    if fs:
                        for kind, val, ph in fs:
                            items.append(dict(page=page, heading=heading, group=group, label=label or "(ohne Bezeichnung)",
                                              kind=kind, value=val, placeholder=ph))
                    elif has_line(c) and i > 0:
                        items.append(dict(page=page, heading=heading, group=group, label=label, kind="linie",
                                          value=text_of(c).strip(), placeholder=False))
    return items, {k: "\n".join(v) for k, v in page_text.items()}


# ---------- what the rules read from the form itself ----------

def deadline(page_texts):
    for line in page_texts.get(1, "").split("\n"):
        if "Uhr" in line:
            d = parse_date(line)
            if d: return d
    return None


def parse_date(s):
    s = s.lower()
    m = re.search(r"\b(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})\b", s)
    if m: return date(int(m[3]), int(m[2]), int(m[1]))
    m = re.search(r"\b(\d{1,2})\.\s*([a-zäöü]+)\s+(\d{4})\b", s)
    if m and m[2] in MONTHS: return date(int(m[3]), MONTHS[m[2]], int(m[1]))
    return None


def reference_rule(page_texts):
    """Years before the deadline, if the form names a limit; None = only «completed»."""
    full = " ".join(page_texts.values()).lower()
    m = re.search(r"(\d+|[a-zäöü]+)\s+jahre?n?\s+vor\s+dem\s+eingabetermin", full)
    if not m: return None
    w = m[1]
    return int(w) if w.isdigit() else NUMWORDS.get(w)


def optional(item):
    return "falls vorhanden" in item["label"].lower() or "freiwillig" in item["heading"].lower()


def conditional(item):
    h = item["heading"].lower()
    return "nur bei" in h or "nur wenn" in h


# ---------- rules ----------

PHONE_FULL = re.compile(r"^(?:\+41|0041|0)\d{9}$")
PHONE_IN = re.compile(r"(?:\+41|0041|0)\s?\d{2}\s?\d{3}\s?\d{2}\s?\d{2}")


def num(v):
    s = re.sub(r"(?i)chf|fr\.|mio\.?|[\s'’]", "", v or "")
    s = s.replace(",", ".")
    return float(s) if re.fullmatch(r"\d+(\.\d+)?", s) else None


def check(path):
    if path.lower().endswith(".pdf"):
        try:
            from pypdf import PdfReader
            has = bool(PdfReader(path).get_fields())
        except Exception:
            has = False
        if not has:
            return [dict(dokument=path.split("/")[-1], ort="ganzes Dokument", regel="-",
                         befund="Dokument ohne Felder, nicht geprüft", schwere="hinweis")]
        return []
    items, pages = read_docx(path)
    doc = path.split("/")[-1]
    dl, years = deadline(pages), reference_rule(pages)
    out = []

    def f(it, regel, befund, schwere="mittel"):
        where = f"Seite {it['page']}, " + " / ".join(x for x in (it["heading"], it["group"], it["label"]) if x)
        out.append(dict(dokument=doc, ort=where, regel=regel, befund=befund, wert=it["value"], schwere=schwere))

    # sections that may stay empty as a whole (conditional)
    cond_filled = {}
    for it in items:
        if conditional(it):
            cond_filled[(it["page"], it["heading"])] = cond_filled.get((it["page"], it["heading"]), False) or bool(it["value"])

    for it in items:
        lab, val = it["label"].lower(), it["value"]
        # R1
        if not val and not optional(it):
            if conditional(it) and not cond_filled.get((it["page"], it["heading"])):
                pass
            else:
                f(it, "R1", "Pflichtfeld leer" + (" (zeigt den Platzhalter)" if it["placeholder"] else ""), "schwer")
            continue
        if not val:
            continue
        # R2, R3
        if "datum" in lab:
            d = parse_date(val)
            if not d:
                f(it, "R2", "Datum unvollständig (Tag, Monat und Jahr nötig)")
            elif dl and d > dl:
                f(it, "R3", f"Datum liegt nach dem Eingabetermin {dl:%d.%m.%Y}")
        # R4, R5
        if "bauende" in lab:
            ys = re.findall(r"(?:(\d{1,2})\.)?\s*((?:19|20)\d{2})", val)
            if not ys:
                f(it, "R4", "Bauende nicht lesbar")
            else:
                mon, yr = ys[-1][0], int(ys[-1][1])
                if dl and (yr > dl.year or (mon and yr == dl.year and int(mon) > dl.month)):
                    f(it, "R5", "Bauende nach dem Eingabetermin: nicht fertiggestellt", "schwer")
                elif years and dl:
                    limit = date(dl.year - years, dl.month, dl.day)
                    if yr < limit.year or (mon and yr == limit.year and int(mon) < limit.month):
                        f(it, "R4", f"Bauende ausserhalb der Frist ({years} Jahre, also ab {limit:%d.%m.%Y})", "schwer")
                    elif yr == limit.year and not mon:
                        f(it, "R4", f"Grenzfall: Bauende {yr} ohne Monat, gültig nur ab {limit:%d.%m.%Y}", "hinweis")
        # R6
        if "telefon" in lab:
            if "mit telefon" in lab:
                if not PHONE_IN.search(val):
                    f(it, "R6", "keine gültige Telefonnummer im Text")
            elif not PHONE_FULL.match(re.sub(r"[\s.\-/()]", "", val)):
                f(it, "R6", "Telefonnummer ungültig (0 und 9 Ziffern oder +41 und 9 Ziffern)")
        # R7
        if lab.startswith("e-mail") and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", val):
            f(it, "R7", "E-Mail-Adresse ungültig")
        # R8
        if lab.startswith("uid-nummer") and not re.fullmatch(r"CHE-\d{3}\.\d{3}\.\d{3}", val.strip()):
            f(it, "R8", "UID-Nummer nicht in der Form CHE-123.456.789")
        # R9
        if any(k in lab for k in ("total mitarbeitende", "davon", "gründungsjahr", "deckung", "baukosten")):
            n = num(val)
            if n is None:
                f(it, "R9", "Zahl erwartet")
            elif "gründungsjahr" in lab and not (1800 <= n <= (dl.year if dl else 2100)):
                f(it, "R9", "Gründungsjahr unplausibel")
        # R11
        if "bauleitung" in (it["group"] + " " + it["label"]).lower() and re.search(r"(?i)später festgelegt|absprache", val):
            f(it, "R11", "Angabe zur Bauleitung, die laut Fussnote nicht bewertet wird", "schwer")

    # R10
    tot = [it for it in items if "total mitarbeitende" in it["label"].lower()]
    for t in tot:
        parts = [it for it in items if it["page"] == t["page"] and it["group"] == t["group"] and it["label"].lower().startswith("davon")]
        nt = num(t["value"]); ns = [num(p["value"]) for p in parts if p["value"]]
        if nt is not None and ns and all(x is not None for x in ns):
            s = sum(ns)
            if s > nt: f(t, "R10", f"Teilzahlen ({s:g}) grösser als das Total ({nt:g})")
            elif s < nt: f(t, "R10", f"Teilzahlen ({s:g}) ergeben nicht das Total ({nt:g})", "hinweis")
    return out


if __name__ == "__main__":
    res = []
    for p in sys.argv[1:]:
        res += check(p)
    json.dump(res, sys.stdout, ensure_ascii=False, indent=1)
    print()
