#!/usr/bin/env python3
"""Schritt 1: prüft auf dem aktuellen Stand, ob die bekannten Sackgassen aus dem FigJam (30.11.2026) noch bestehen.

Jede Prüfung bedient die App im Browser (eigener Raum, «Mit Beispielprojekt starten», 127.0.0.1) und liest danach,
was sichtbar ist. Ausgabe: Tabelle «besteht» oder «behoben» mit Beleg. Aufruf (Server auf 127.0.0.1:8766):
    python3 tests/ux-agent/sackgassen.py
Stand 04.12.2026 (main fcce363): 1, 2, 5, 7 bestehen; 4 behoben. Von Rox bestätigt am 04.12.2026.
"""
import os, re, sys, tempfile
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from uiengine import Session  # noqa: E402

APP = os.environ.get("ARK_BASE", "http://127.0.0.1:8766/")


def find(lk, rx, n=0):
    hits = [e for e in lk["elemente"] if re.search(rx, e.get("text", ""))]
    return hits[n]["id"] if len(hits) > n else None


def texts(lk):
    return [e.get("text", "") for e in lk["elemente"]]


def s1(s):
    """Nach Freigabe und «bezahlt»: Weg zur nächsten Rechnung «Zu prüfen» in der geöffneten Rechnung?"""
    s.click(find(s.look(), r"^Rechnungen$"))
    s.click(find(s.look(), r"Zu prüfen$"))
    lk = s.look()
    s.click(find(lk, r"^(Trotzdem )?[Ff]reigeben$"))
    after_approve = texts(s.look())
    s.click(find(s.look(), r"^Als bezahlt markieren$"))
    after_paid = texts(s.look())
    nxt = [t for t in after_approve + after_paid if re.search(r"nächste", t, re.I)]
    return (not nxt), "Nach Freigabe: " + ", ".join(t for t in after_approve if t) + " | Nach «bezahlt»: " + ", ".join(t for t in after_paid if t)


def s2(s):
    """Nach der Mahnung: Hinweis auf weitere fällige Honorare?"""
    s.click(find(s.look(), r"^Rechnungen$"))
    s.click(find(s.look(), r"^Honorar$"))
    s.click(find(s.look(), r"Mahnung fällig$"))
    s.click(find(s.look(), r"Mahnung$"))
    lk = s.look()
    more = s.pg.evaluate("FEES().filter(f=>remDue(f)).length")
    hint = [t for t in lk["text"] + texts(lk) if re.search(r"weitere|fällig", t, re.I) and not re.search(r"^fällig \d", t)]
    return (more > 0 and not hint), f"Weitere fällige Honorare in den Daten: {more}. Sichtbar nach der Mahnung: " + " | ".join(lk["text"][:6])


def s4(s):
    """Neues Projekt: «Alles erledigt» ohne Hinweis auf den Kostenvoranschlag? Summen aus dem Excel geprüft?"""
    s.click(find(s.look(), r"^＋ Neues Projekt$"))
    lk = s.look()
    s.type(find(lk, r"^Projektname$"), "Prüfung Sackgasse 4")
    s.click(find(s.look(), r"^Projekt anlegen$"))
    lk = s.look()
    a = any("Alles erledigt" in t for t in lk["text"]) or not any("Kostenvoranschlag hochladen" in t for t in lk["text"] + texts(lk))
    # Excel mit falscher Summenformel (Vorlage der App mit Fehler)
    import base64
    x = s.pg.evaluate("""async()=>{await libXLSX();const ws=XLSX.utils.aoa_to_sheet(kvTemplate(true)),wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'KV');return XLSX.write(wb,{type:'base64',bookType:'xlsx'});}""")
    tmp = os.path.join(tempfile.mkdtemp(), "kv-summenfehler.xlsx")
    open(tmp, "wb").write(base64.b64decode(x))
    s.pg.locator("#main input[type=file]").first.set_input_files(tmp)
    s.pg.wait_for_timeout(1500)
    ov = s.pg.evaluate("(document.querySelector('#overlay')||{}).innerText||''")
    b = "Eine Summe im Excel stimmt nicht" not in ov
    return (a or b), f"Neues Projekt zeigt «Kostenvoranschlag hochladen»: {'nein' if a else 'ja'}. Summenfehler gemeldet: {'nein' if b else 'ja'}"


def s5(s):
    """Kostenstand: Versand an die Bauherrschaft?"""
    s.click(find(s.look(), r"^Budget$"))
    s.click(find(s.look(), r"^Weitere Aktionen$"))
    lk = s.look()
    mail = [t for t in texts(lk) if re.search(r"mail|senden|schicken", t, re.I)]
    return (not mail), "Menü «···» im Budget: " + ", ".join(t for t in texts(lk) if t and t != "×")


def s7(s):
    """Abgelaufene Unterlage: «Neue Version ablegen» im Menü? Nach dem Ablegen weiter «abgelaufen»?"""
    s.click(find(s.look(), r"^Büroprofil$"))
    lk = s.look()
    s.click(find(lk, r"abgelaufen$"))
    menu = s.pg.evaluate("[...document.querySelectorAll('[role=menu] button,[role=menu] a,.pop button')].filter(e=>e.offsetParent).map(e=>e.innerText.trim())")
    s.pg.keyboard.press("Escape")
    s.pg.wait_for_timeout(300)
    s.upload(find(s.look(), r"^Neue Unterlage ablegen$"), "MUSTER Handelsregisterauszug.pdf")
    still = s.pg.evaluate("docsFor('firm','firm').some(d=>/Handelsregister/.test(d.name)&&docValid(d)&&docValid(d).c==='crit')")
    a = not any(re.search(r"neue version|ersetzen", m, re.I) for m in menu)
    return (a or still), f"Menü der Zeile «neue Unterlage ablegen»: {', '.join(menu)}. Nach dem Ablegen weiter abgelaufen: {'ja' if still else 'nein'}"


CHECKS = [("1", "Nach «bezahlt» kein Weg zur nächsten Rechnung «Zu prüfen»", s1),
          ("2", "Nach der Mahnung kein Hinweis auf weitere fällige Honorare", s2),
          ("4", "Neues Projekt «Alles erledigt» ohne Hinweis auf den Kostenvoranschlag; Excel-Summen nicht geprüft", s4),
          ("5", "Kein «Per E-Mail an die Bauherrschaft»", s5),
          ("7", "Kein «Neue Version ablegen»; alte Unterlage bleibt «abgelaufen»", s7)]


def main():
    out = tempfile.mkdtemp(prefix="ux-sackgassen-")
    rows = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        for nr, name, fn in CHECKS:
            s = Session(b, APP, "SG" + nr, os.path.join(out, nr))
            try:
                exists, proof = fn(s)
            finally:
                s.close()
            rows.append((nr, name, "besteht" if exists else "behoben", proof))
        b.close()
    print("| Ziel | Sackgasse (FigJam 30.11.) | Heute | Beleg |\n|---|---|---|---|")
    for r in rows:
        print("| " + " | ".join(r) + " |")
    return 0


if __name__ == "__main__":
    sys.exit(main())
