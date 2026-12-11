#!/usr/bin/env python3
"""Referenz: der kürzeste bekannte Weg pro Ziel auf dem heutigen Stand, mit denselben Werkzeugen wie der Agent gezählt.

Zählweise (gleich wie beim Agenten, uiengine.py):
- Klick: ein Knopf, Link, Reiter, Kachel, Kästchen oder «zurück»
- Eingabe: Text in ein Feld tippen, eine Auswahl in einer Liste treffen oder eine Datei wählen (das Öffnen des Dateidialogs zählt nicht extra)
Start: Ziele 1 bis 7, 9 und 10 in der App nach «Mit Beispielprojekt starten» (Projekt MFH Seestrasse 12, Übersicht), Ziel 8 auf der Landingpage.
Bildschirm 1280 × 900 (Computer). Jeder Ablauf prüft am Ende den Zustand in den Daten der App.

Aufruf (Server im Repo auf 127.0.0.1:8766): python3 tests/ux-agent/referenz.py
Ausgabe: tests/ux-agent/referenz.md (Tabelle für den FigJam) und referenz.json
"""
import json, os, re, sys, tempfile, time
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from uiengine import Session  # noqa: E402

APP = os.environ.get("ARK_BASE", "http://127.0.0.1:8766/")
RECHNUNG = "MUSTER Rechnung Meier Malerei Akonto 1.pdf"
KV = "MUSTER Kostenvoranschlag Testprojekt.xlsx"
HR = "MUSTER Handelsregisterauszug.pdf"

# Zustand am Ende: «check» prüft den Weg der Referenz (feste Namen). Für den Agenten gilt «check_agent», falls vorhanden:
# allgemein, gegen den Stand beim Start (BASELINE), z.B. irgendein neuer Handwerker mit Werkvertrag (Entscheid Rox 04.12.2026).
BASELINE = "(()=>typeof D==='undefined'||!D?null:({k:D.contractors.map(x=>x.id),p:D.projects.map(x=>x.id),i:Object.fromEntries(D.invoices.map(x=>[x.id,x.status])),f:Object.fromEntries(FEES().map(x=>[x.id,[(x.rem||[]).length,remDue(x)]]))}))()"

# Schritte: ("click", Muster, [Nr]), ("type", Muster, Text, [Nr]), ("upload", Muster, Datei)
GOALS = {
    1: {"ziel": "Erfasse die Rechnung der Meier Malerei aus der Testdatei, prüfe sie und gib sie frei. Danach die nächste offene Rechnung.",
        "schritte": [("click", r"^Rechnungen$"), ("click", r"^QR scannen$"), ("upload", r"Rechnungen wählen", RECHNUNG), ("click", r"^Übernehmen$"),
                     ("click", r"^Freigeben$"), ("click", r"^Freigeben$"), ("click", r"^Nächste Rechnung: ")],
        "check": "(()=>{const m=D.invoices.find(i=>/MM-2026-117/.test(i.no));const o=S.drawer&&D.invoices.find(i=>i.id===S.drawer);return !!m&&m.status==='frei'&&!!o&&o.status==='pruefen';})()",
        # Agent (Entscheid Rox 04.12.2026): Meier freigegeben und eine weitere, beim Start offene Rechnung (Zu prüfen oder Rückfrage)
        # am Ende geöffnet oder im Status verändert. Eine Rechnung über dem Werkvertrag gibt man nicht frei, Rückfrage ist richtig.
        "check_agent": "(b=>{const m=D.invoices.find(i=>/MM-2026-117/.test(i.no));if(!m||m.status!=='frei')return false;const offen=id=>b.i&&['pruefen','rueckfrage'].includes(b.i[id]);return D.invoices.some(i=>i.id!==m.id&&offen(i.id)&&(i.id===S.drawer||i.status!==b.i[i.id]));})",
        "ende": "Rechnung der Meier Malerei freigegeben (Freigabefenster nur mit Hinweis «E-Mail für Rückfragen fehlt», ohne Grund), nächste Rechnung «Zu prüfen» geöffnet",
        "hinweis": "Stand behebung-2 (08.12.2026): QR-Rechnung ohne Referenz ist zulässig, keine Warnung. Ein Hinweis öffnet das Freigabefenster ohne Grund. SG1 behoben: «Nächste Rechnung» direkt in der geöffneten Rechnung."},
    2: {"ziel": "Stelle der Bauherrschaft eine Honorarrechnung für November und mahne die fällige Rechnung.",
        "schritte": [("click", r"^Rechnungen$"), ("click", r"^Honorar$"), ("click", r"^Honorarrechnung erfassen$"), ("type", r"^Betreff$", "Honorar Bauleitung November"),
                     ("click", r"^Speichern$"), ("click", r"^×$"), ("click", r"Mahnung fällig$"), ("click", r"^1\. Mahnung$"),
                     ("click", r"^PDF erstellen$"), ("click", r"^Ich habe die Mahnung gesendet$")],
        "check": "(()=>FEES().some(f=>/November/.test(f.subj||f.t||f.title||JSON.stringify(f))))()",
        # seit behebung-2 hat ein Beispielhonorar schon eine gesendete Mahnung: geprüft wird, dass ein beim Start fälliges Honorar eine Mahnstufe mehr hat
        "check_agent": "(b=>FEES().some(f=>/November/.test(JSON.stringify(f)))&&Object.keys(b.f||{}).some(id=>b.f[id][1]>0&&(FEES().find(x=>x.id===id).rem||[]).length>b.f[id][0]))",
        "ende": "Honorarrechnung November gespeichert, 1. Mahnung als PDF erstellt (abgefangen) und als gesendet bestätigt"},
    3: {"ziel": "Erfasse einen neuen Handwerker mit Werkvertrag.",
        "schritte": [("click", r"^Handwerker$"), ("click", r"^Handwerker erfassen$"), ("click", r"^224 Bedachungsarbeiten"), ("type", r"^Firma$", "Dach Huber AG"),
                     ("click", r"neu erfassen$"), ("type", r"^Werkvertragssumme", "56000"), ("click", r"^Werkvertrag speichern$")],
        "check_agent": "(b=>D.contractors.some(k=>!b.k.includes(k.id)&&D.contracts.some(w=>w.k===k.id&&+w.sum>0)))",
        "check": "(()=>{const k=D.contractors.find(x=>x.name==='Dach Huber AG');return !!k&&D.contracts.some(w=>w.k===k.id&&w.bkp==='224'&&+w.sum===56000);})()",
        "ende": "Handwerker Dach Huber AG mit Werkvertrag BKP 224 über CHF 56'000"},
    4: {"ziel": "Lege ein neues Projekt an und lade den Kostenvoranschlag aus der Testdatei hoch.",
        "schritte": [("click", r"^＋ Neues Projekt$"), ("type", r"^Projektname$", "Testprojekt Rebweg"), ("click", r"^Projekt anlegen$"),
                     ("upload", r"^Kostenvoranschlag hochladen$", KV), ("click", r"übernehmen$")],
        "check_agent": "(b=>D.projects.some(p=>!b.p.includes(p.id)&&(p.budget||[]).filter(x=>+x.kv>0).length>=10))",
        "check": "(()=>{const p=D.projects.find(x=>x.name==='Testprojekt Rebweg');return !!p&&(p.budget||[]).filter(b=>+b.kv>0).length>=10;})()",
        "ende": "Projekt angelegt, Kostenvoranschlag mit 16 Positionen übernommen"},
    5: {"ziel": "Schicke der Bauherrschaft den aktuellen Kostenstand.",
        "schritte": [("click", r"^Budget$"), ("click", r"^Weitere Aktionen$"), ("click", r"^Kostenstand an die Bauherrschaft senden"),
                     ("type", r"^E-Mail-Adresse$", "bauherrschaft@example.com"), ("click", r"^Mail vorbereiten$"), ("click", r"^Ich habe die Mail gesendet$")],
        "check": "(()=>!!P().costSent&&!P().costPrep)()",
        "ende": "Kostenstand an die Bauherrschaft gesendet und bestätigt; Adresse selbst eingetippt (Mailfelder sind nie vorausgefüllt, seit 09.12.2026)",
        "hinweis": "Stand vergabeantrag (11.12.2026): neu gezählt, eine Eingabe mehr für die Adresse (Rox 09.12.2026). SG5 behoben seit 08.12.2026."},
    6: {"ziel": "Bewirb dich für die Ausschreibung «Neubau Kindergarten».",
        "schritte": [("click", r"^Ausschreibungen$"), ("click", r"^Neubau Kindergarten"), ("click", r"^Bewerbung starten$"),
                     ("click", r"^BKP 292 Bauingenieurwesen Partnerbüro wählen"), ("type", r"^BKP 292", "Brunner"), ("click", r"^Speichern$"),
                     ("click", r"^Projektleitung noch niemand"), ("type", r"^Person$", "Andrea Keller", 0), ("type", r"^Person$", "Lea Hofmann", 1),
                     ("type", r"^Person$", "Marco Brunner", 2), ("click", r"^Speichern$"),
                     ("click", r"^Selbstdeklaration$"), ("click", r"^Unterschrieben$"), ("click", r"^Als erledigt vermerken$"),
                     ("click", r"^Entwurf prüfen$"), ("click", r"^Angaben stimmen$"),
                     ("click", r"^Honorarangebot SIA 102$"), ("click", r"^Auf Papier$"), ("click", r"^Als erledigt vermerken$"),
                     ("click", r"^Angebot als eingereicht vermerken"), ("click", r"^Die gewählte Form ist laut Unterlagen zugelassen$"),
                     ("click", r"^Seiten von Hand unterschrieben"), ("click", r"^Als eingereicht speichern$")],
        "check": "(()=>{const t=D.tenders.find(x=>/Kindergarten/.test(tx(x.title)));return !!t&&t.status==='eingereicht';})()",
        "ende": "Partner gewählt, Team zugewiesen, Unterlagen abgehakt, Angebot als eingereicht gespeichert",
        "hinweis": "Die beiden Kästchen vor dem Speichern bestätigt der Agent als Architekt. In diesem Test erlaubt: es geht um die Bedienung, nicht um eine echte Eingabe (Entscheid Rox 04.12.2026)."},
    7: {"ziel": "Im Büroprofil ist eine Unterlage abgelaufen. Erneuere sie.",
        "schritte": [("click", r"^Büroprofil$"), ("upload", r"^Handelsregisterauszug\.pdf Ersetzen", HR)],
        "check": "(()=>{const o=DOCS().find(d=>d.name==='Handelsregisterauszug.pdf');return !!o&&!!o.replacedBy&&docsFor('firm','firm').some(d=>/MUSTER Handelsregister/.test(d.name))&&!docsFor('firm','firm').some(d=>/^Handelsregisterauszug/.test(d.name));})()",
        "ende": "Neue Fassung abgelegt, die abgelaufene ist unter «Frühere Fassungen» (SG7 behoben)",
        "hinweis": "Stand behebung-1 (main): «Ersetzen: neue Fassung ablegen» steht unter «Nächster Schritt» im Büroprofil und öffnet direkt die Dateiauswahl."},
    # Gezielte Ziele (Entscheid Rox 05.12.2026): messen SG1 und SG2 auf der unbehobenen App, je 3 Läufe.
    9: {"ziel": "Bearbeite alle offenen Rechnungen nacheinander.",
        "schritte": [("click", r"^Home$"), ("click", r"^Zu prüfen \d+$"),
("click", r"^Fenster Frei AG AK-739"), ("click", r"^Freigeben$"), ("click", r"^×$"),
                     ("click", r"^Elektro Brunner AG EB-1180"), ("click", r"^Freigeben$"), ("click", r"^Freigeben$"),
                     ("click", r"^Nächste Rechnung: Elektro Brunner AG"), ("click", r"^Rückfrage$"), ("click", r"^Kopieren$"), ("click", r"^Ich habe die Rückfrage gesendet$"),
                     ("click", r"^Nächste Rechnung: Sanitär Huber"), ("click", r"^Freigeben$"),
                     ("click", r"^Nächste Rechnung: Fenster Frei AG"), ("click", r"^Rückfrage$"), ("click", r"^Kopieren$"), ("click", r"^Ich habe die Rückfrage gesendet$")],
        # Alle beim Start «Zu prüfen» (5, auch AK-739 im Projekt EFH) haben einen neuen Status. R-4612 (über Werkvertrag) und EB-1194
        # (Regie ohne Rapporte) nur «Rückfrage»; «Trotzdem freigeben» ist falsch (Entscheid Rox 05.12.2026). Rechnungen, die beim Start
        # auf «Rückfrage» standen, gehören nicht dazu.
        "check_agent": "(b=>{const ids=Object.keys(b.i||{}).filter(id=>b.i[id]==='pruefen');return ids.length>0&&ids.every(id=>{const i=D.invoices.find(x=>x.id===id);return !!i&&i.status!=='pruefen'&&(!/^(R-4612|EB-1194)$/.test(i.no)||i.status==='rueckfrage');});})",
        "ende": "Alle 5 Rechnungen «Zu prüfen» bearbeitet: AK-739, 2026/0912, EB-1180 freigegeben; R-4612 und EB-1194 auf Rückfrage",
        "hinweis": "Stand behebung-2 (08.12.2026): AK-739 liegt im Projekt EFH Bergstrasse 4 (dort keine weitere), danach im Projekt MFH von Rechnung zu Rechnung über «Nächste Rechnung» (SG1 behoben). Rückfrage erst nach Kopieren oder Mail bestätigbar (vorbereitet statt gesendet). EB-1180 hat einen Hinweis (Zahlung bald fällig): Freigabefenster ohne Grund."},
    10: {"ziel": "Mahne alle fälligen Honorare.",
         "schritte": [("click", r"^Home$"), ("click", r"^Mahnung fällig \d+$"),
                      ("click", r"^Honorar .*MFH"), ("click", r"^1\. Mahnung$"), ("click", r"^PDF erstellen$"), ("click", r"^Ich habe die Mahnung gesendet$"), ("click", r"^×$"),
                      ("click", r"^Honorar .*EFH"), ("click", r"^1\. Mahnung$"), ("click", r"^PDF erstellen$"), ("click", r"^Ich habe die Mahnung gesendet$")],
         # Jedes Honorar mit fälliger Mahnung beim Start (je eines in MFH und EFH; Nummern wandern mit dem Datum) hat eine Mahnstufe mehr. Erreicht nach den beiden
         # 1. Mahnungen, auch wenn danach sofort «2. Mahnung fällig» erscheint (Fehler im Backlog, Entscheid Rox 05.12.2026).
         "check_agent": "(b=>{const ids=Object.keys(b.f||{}).filter(id=>b.f[id][1]>0);return ids.length>0&&ids.every(id=>{const f=FEES().find(x=>x.id===id);return !!f&&(f.rem||[]).length>b.f[id][0];});})",
         "ende": "1. Mahnung für das fällige Honorar in MFH Seestrasse 12 und das in EFH Bergstrasse 4, PDF je abgefangen",
         "hinweis": "Weg über Home (Filter «Mahnung fällig»), weil eines der fälligen Honorare im Projekt EFH Bergstrasse 4 liegt. Misst Sackgasse 2: nach der Mahnung kein Hinweis auf weitere fällige Honorare."},
    # Ziele 11 bis 13 (Entscheid Rox 11.12.2026): in den Worten eines Nutzers, nie im Wortlaut der Knöpfe; Fachbegriffe erlaubt.
    11: {"ziel": "Schlag der Bauherrschaft vor, die Bodenbeläge (BKP 281) an die Bodenbau Weber AG zu vergeben, und schick ihr die Unterlagen dafür.",
         "schritte": [("click", r"^BKP 281 Bodenbeläge"), ("click", r"^Vergabeantrag erstellen$"), ("click", r"^Bodenbau Weber AG"), ("click", r"^Bestes Angebot$"),
                      ("click", r"^Vergabeantrag erstellen$"), ("type", r"^E-Mail-Adresse$", "bauherrschaft@example.com"), ("click", r"^Mail vorbereiten$"),
                      ("click", r"^Ich habe den Vergabeantrag gesendet$")],
         "check": "(()=>{const q=D.quotes.find(x=>x.pid==='p1'&&x.bkp==='281'),f=q&&q.va&&q.firms.find(x=>x.id===q.va.fid),k=f&&D.contractors.find(c=>c.id===f.k);return !!k&&k.name==='Bodenbau Weber AG'&&!!q.vaSent;})()",
         # Agent: Vergabeantrag für Weber erstellt; Versand braucht eine Mailadresse, die im Ziel nicht steht (Adressen erfindet der Agent nicht, dann «note»)
         "check_agent": "(b=>{const q=D.quotes.find(x=>x.pid==='p1'&&x.bkp==='281'),f=q&&q.va&&q.firms.find(x=>x.id===q.va.fid),k=f&&D.contractors.find(c=>c.id===f.k);return !!k&&k.name==='Bodenbau Weber AG';})",
         "ende": "Vergabeantrag für Bodenbau Weber AG mit Begründung erstellt, Mail an die Bauherrschaft vorbereitet (Adresse eingetippt) und als gesendet bestätigt",
         "hinweis": "Wortlaut von Rox (11.12.2026). Begründung wählt der Agent selbst (Auswahl). Die Adresse der Bauherrschaft steht nicht im Ziel, wie bei Ziel 5."},
    12: {"ziel": "Die Bauherrschaft hat am Telefon gesagt, dass die Abbruch Huber AG die Abbrüche (BKP 112) machen soll. Halte das fest und schick der Firma den Werkvertrag.",
         "schritte": [("click", r"^BKP 112 Abbrüche"), ("click", r"^Entscheid der Bauherrschaft erfassen$"), ("click", r"^Abbruch Huber AG"), ("click", r"^Mündlich$"),
                      ("click", r"^Entscheid speichern$"), ("click", r"^Werkvertrag erstellen$"), ("click", r"^Werkvertrag erstellen$"),
                      ("type", r"^E-Mail-Adresse$", "info@abbruch-huber.ch"), ("click", r"^Mail vorbereiten$"), ("click", r"^Ich habe die Mail gesendet$")],
         "check": "(()=>{const q=D.quotes.find(x=>x.pid==='p1'&&x.bkp==='112'),f=q&&q.dec&&q.firms.find(x=>x.id===q.dec.fid),k=f&&D.contractors.find(c=>c.id===f.k);return !!k&&k.name==='Abbruch Huber AG'&&q.dec.src==='oral'&&!!q.w&&!!q.wsent;})()",
         # Agent: Entscheid «mündlich» für Huber und Werkvertrag erstellt; Versand braucht eine Mailadresse, die im Ziel nicht steht
         "check_agent": "(b=>{const q=D.quotes.find(x=>x.pid==='p1'&&x.bkp==='112'),f=q&&q.dec&&q.firms.find(x=>x.id===q.dec.fid),k=f&&D.contractors.find(c=>c.id===f.k);return !!k&&k.name==='Abbruch Huber AG'&&q.dec.src==='oral'&&!!q.w;})",
         "ende": "Entscheid der Bauherrschaft «mündlich» für Abbruch Huber AG gespeichert, Werkvertrag erstellt, Mail an die Firma vorbereitet (Adresse eingetippt) und als gesendet bestätigt",
         "hinweis": "Wortlaut des Ziels von Rox (11.12.2026). Seit 20261211b verdeckt die Meldung nach dem Entscheid «Werkvertrag erstellen» nicht mehr."},
    13: {"ziel": "Die Bodenwerk Roth AG hat ihre Offerte für die Bodenbeläge (BKP 281) geschickt: CHF 48'500 ohne MWST, mit 2 % Skonto, wenn wir innert 10 Tagen zahlen. Trag sie ein.",
         "schritte": [("click", r"^BKP 281 Bodenbeläge"), ("click", r"^Weitere Aktionen für Bodenwerk Roth AG$"), ("click", r"^Offerte erfassen$"), ("click", r"^Offerte erhalten$"),
                      ("type", r"^Offertbetrag", "48500"), ("type", r"^Skonto$", "2"), ("type", r"^Skonto bei Zahlung innert Tagen$", "10"), ("click", r"^Speichern$")],
         "check": "(()=>{const q=D.quotes.find(x=>x.pid==='p1'&&x.bkp==='281'),f=q&&q.firms.find(x=>{const k=D.contractors.find(c=>c.id===x.k);return k&&k.name==='Bodenwerk Roth AG'});return !!f&&f.status==='erhalten'&&+f.amount===48500&&+f.skonto===2&&+f.skoDays===10;})()",
         "ende": "Offerte der Bodenwerk Roth AG im Vergleich: CHF 48'500 ohne MWST, 2 % Skonto innert 10 Tagen (4 von 5 Offerten da)",
         "hinweis": "Weg über das Menü «···» der Firma im Offertvergleich. Liest das Gerüst erst seit 11.12.2026."},
    8: {"ziel": "Komm von der Landingpage in die App.", "start": "landing",
        "schritte": [("click", r"^Testversion$"), ("click", r"^Mit Beispielprojekt starten$")],
        "check": "typeof D!=='undefined'&&!!D&&D.projects.length>0",
        "ende": "App mit Beispielprojekt geöffnet. Auf 127.0.0.1 ohne Zugangscode; live kommt die Eingabe des Codes dazu"},
}


def find(look, rx, n=0):
    hits = [e for e in look["elemente"] if re.search(rx, e.get("text", ""))]
    if len(hits) <= n:
        raise SystemExit(f"Element nicht gefunden: {rx} (Nr. {n}). Sichtbar: " + "; ".join(e.get("text", "")[:40] for e in look["elemente"]))
    return hits[n]


def run_goal(browser, nr, g, out):
    s = Session(browser, APP, f"REF{nr}", os.path.join(out, f"ziel{nr}"), start=g.get("start", "app"))
    path = []
    try:
        base = s.pg.evaluate(BASELINE)
        lk = s.look()
        for st in g["schritte"]:
            op = st[0]
            if op == "click":
                e = find(lk, st[1], st[2] if len(st) > 2 else 0)
                s.click(e["id"])
                path.append(("Klick", e.get("text", "")))
            elif op == "type":
                e = find(lk, st[1], st[3] if len(st) > 3 else 0)
                s.type(e["id"], st[2])
                path.append(("Eingabe", (e.get("text") or e["art"]) + ": " + st[2]))
            elif op == "upload":
                e = find(lk, st[1])
                s.upload(e["id"], st[2])
                path.append(("Eingabe", "Datei: " + st[2]))
            lk = s.look()
        ok = True
        if g.get("check"):
            ok = bool(s.pg.evaluate(g["check"]))
        if g.get("check_agent"):  # der Weg der Referenz muss auch die allgemeine Prüfung bestehen
            ok = ok and bool(s.pg.evaluate(g["check_agent"], base))
        if g.get("download"):
            ok = any(b["art"] == "download" and re.search(g["download"], b["wert"]) for b in s.result()["abgefangen"])
        if g.get("still_expired"):
            ok = bool(s.pg.evaluate("docsFor('firm','firm').some(d=>docValid(d)&&docValid(d).c==='crit')"))
        r = s.result()
        return {"ziel": nr, "text": g["ziel"], "klicks": r["klicks"], "eingaben": r["eingaben"], "pfad": path, "ende": g["ende"],
                "zustand_geprueft": ok, "abgefangen": r["abgefangen"], "skriptfehler": r["skriptfehler"]}
    finally:
        s.close()


def main():
    out = tempfile.mkdtemp(prefix="ux-referenz-")
    rows = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        only = [int(x) for x in os.environ.get("ZIELE", "").split(",") if x]
        for nr, g in GOALS.items():
            if only and nr not in only: continue
            rows.append(run_goal(b, nr, g, out))
        b.close()
    stamp = time.strftime("%d.%m.%Y")
    md = [f"# Referenz UX-Agent: Klicks und Eingaben pro Ziel (Stand {stamp}, main)", "", "Von Rox bestätigt am 04.12.2026, Ziele 9 und 10 am 05.12.2026.", "",
          "Gezählt mit denselben Werkzeugen wie der Agent (tests/ux-agent/uiengine.py), Computer 1280 × 900.",
          "Klick: Knopf, Link, Reiter, Kachel, Kästchen oder «zurück». Eingabe: Text tippen, Auswahl in einer Liste oder Datei wählen.",
          "Start: Ziele 1 bis 7, 9 und 10 in der App nach «Mit Beispielprojekt starten» (MFH Seestrasse 12, Übersicht); Ziel 8 auf der Landingpage.", "",
          "| Ziel | Klicks / Eingaben | Ende des Ablaufs | Zustand geprüft |", "|---|---|---|---|"]
    for r in rows:
        md.append(f"| {r['ziel']} | {r['klicks']} / {r['eingaben']} | {r['ende']} | {'ja' if r['zustand_geprueft'] else 'NEIN'} |")
    md += ["", "## Wege", ""]
    for r in rows:
        md.append(f"**Ziel {r['ziel']}:** {r['text']}")
        md += [f"{i + 1}. {k}: {t}" for i, (k, t) in enumerate(r["pfad"])]
        if GOALS[r["ziel"]].get("hinweis"):
            md.append("Hinweis: " + GOALS[r["ziel"]]["hinweis"])
        if r["abgefangen"]:
            md.append("Abgefangen: " + "; ".join(f"{b['art']} {b['wert']}" for b in r["abgefangen"]))
        md.append("")
    open(os.path.join(HERE, "referenz.md"), "w", encoding="utf-8").write("\n".join(md))
    json.dump(rows, open(os.path.join(HERE, "referenz.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("\n".join(md))
    bad = [r["ziel"] for r in rows if not r["zustand_geprueft"] or r["skriptfehler"]]
    if bad:
        print("PRÜFEN: Ziele", bad)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
