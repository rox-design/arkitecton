"""Misst, wie zuverlässig arkitecton Beträge aus Offerten liest.

Alle PDFs in tests/offerten/ laufen durch dieselbe Leselogik wie die App (pdf.js aus vendor/, pdfText und guessOffer
aus dem Code), und zwar für beide Fassungen nebeneinander: main (live) und test-feedback. Der Code wird direkt aus git
gelesen (git show), der Ordner muss also nicht umgeschaltet werden. Kein KI-Modell, keine Kosten, kein Server nötig.

Verglichen wird mit den Werten, die Rox in <name>.werte.txt eingetragen hat. Leere Felder werden nicht gezählt.
Beim Betrag wird doppelt gemessen (Entscheid Rox 20.12.2026):
  a) «Brutto exkl. MWST»: der gelesene Betrag vor Rabatt, wie er im Feld «Offertbetrag» der App landet
  b) «Offertbetrag ohne MWST»: das Total exkl. MWST nach dem Rabatt- und Skontoabzug der App (ihre Rechnung qCalc)
So zeigt sich, ob ein Fehler beim Lesen des Betrags oder beim Abzug entsteht.
Jedes Feld fällt in eine von vier Kategorien (Entscheid Rox 18.12.2026):
  richtig                 der gelesene Wert stimmt (oder es gibt keinen und die App liest keinen)
  falsch                  ein Wert wurde still übernommen, stimmt aber nicht: die gefährlichste Kategorie, der Nutzer merkt es nicht
  nicht gelesen           kein Wert gefunden
  zur Auswahl angeboten   mehrere Werte zur Auswahl, der richtige ist dabei
Mehrere Werte zur Auswahl ohne den richtigen passen in keine der vier und werden getrennt gezählt («noch nicht eingeteilt»).
Bei falsch, nicht gelesen und noch nicht eingeteilt steht, wo der Fehler entsteht:
  Auslesen  = der korrekte Wert steht nirgends im Text, den pdf.js aus dem PDF holt
  Bestimmen = der korrekte Wert steht im Text, die App hat aber einen anderen (oder keinen) gewählt
Felder, für die die App keine Regel hat (allgemeiner Abzug, MWST-Betrag, Total inkl. MWST, Datum), sind «nicht gelesen».

Aufruf im Repo:  python3 tests/offerten/auswerten.py
Der ausgelesene Text jeder Offerte liegt danach in tests/offerten/ausgabe/<fassung>/ (nicht im Repo)."""
import asyncio, base64, glob, os, re, subprocess, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
FASSUNGEN = [("main", "origin/main"), ("test-feedback", "origin/test-feedback"), ("offerten-lesen", "offerten-lesen")]
FELDER = [  # Schlüssel, Bezeichnung in der Vorlage, Art
    # a) Betrag vor Rabatt, so wie die App ihn ins Feld «Offertbetrag» schreibt
    ("brutto", "Brutto exkl. MWST", "chf"),
    # b) Total exkl. MWST nach Rabatt und Skonto, so wie die App es mit ihrer eigenen Rechnung (qCalc) aus dem Gelesenen ergibt
    ("betrag", "Offertbetrag ohne MWST", "chf"),
    ("rabatt", "Rabatt", "wert"),
    ("skonto", "Skonto", "wert"),
    ("abzug", "Allgemeiner Abzug", "wert"),
    ("mwst", "MWST-Betrag", "chf"),
    ("total", "Total inkl. MWST", "chf"),
    ("skoselbst", "Skonto selbst abgezogen (CHF)", "chf"),  # berechnet, nicht gelesen (Rox 20.12.2026)
    ("datum", "Datum (TT.MM.JJJJ)", "datum"),
]
OHNE_REGEL = {"abzug", "mwst", "total", "datum", "skoselbst"}  # die App liest diese Felder heute nicht


def git(ref, path):
    return subprocess.run(["git", "-C", REPO, "show", f"{ref}:{path}"], capture_output=True, check=True).stdout


def stueck(src, start, ende):
    """ein Stück Code aus der App, von start bis vor ende"""
    a = src.index(start)
    b = src.index(ende, a + len(start))
    return src[a:b]


def leselogik(ref):
    """genau die Funktionen der App, als ein Skript für den Browser"""
    core = git(ref, "js/01-core.js").decode()
    inv = git(ref, "js/07-invoices.js").decode()
    forms = git(ref, "js/08-forms.js").decode()
    quotes = git(ref, "js/12-quotes.js").decode()
    r2 = re.search(r"const r2=.*?;\n", core).group(0)
    load = stueck(inv, "function loadPdfJs(", "\nconst isPdf")
    pdftext = stueck(forms, "async function pdfText(", "\nfunction guessOfferSum")
    guess = stueck(quotes, "const uniqA=" if "const uniqA=" in quotes else "function guessOffer(", "/* the firm")
    shell = git(ref, "js/03-shell.js").decode()
    r05 = re.search(r"const r05=.*?;\n", shell).group(0)
    qa = quotes.index("function qCalc(o){")
    ende = min(i for i in (quotes.find("totWV:tot};}", qa), quotes.find("return r;}", qa)) if i > 0)
    qcalc = quotes[qa:quotes.index("}", ende + 8) + 1] if quotes.startswith("return r;}", ende) else quotes[qa:ende + len("totWV:tot};}")]
    return (f'const ROOT="/ref/";let pdfLib=null;{r2}{r05}\n{load}\n{pdftext}\n{guess}\n{qcalc}\n'
            'window.__lesen=async b64=>{const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));'
            'const file=new File([bin],"offerte.pdf",{type:"application/pdf"});'
            'let lines=[];try{lines=await pdfText(file);}catch(e){return {fehler:String(e),lines:[]};}'
            'const g=lines.length?guessOffer(lines):{found:{}};'
            # b) die eigene Rechnung der App: Total exkl. MWST nach Rabatt und Skonto, für den Betrag oder jeden Kandidaten
            'const nach=a=>qCalc({amount:a,rabatt:g.rabatt||0,skonto:g.skonto||0,spesen:g.spesen||0,mwst:g.mwst}).netSk;'
            # offerten-lesen liest das Total exkl. MWST laut Offerte direkt (netEx); die älteren Fassungen rechnen es aus dem Betrag
            'g.nach=g.netEx!=null?g.netEx:g.amount!=null?nach(g.amount):null;'
            'g.nachCands=g.cands?(g.candsFor==="netEx"?g.cands.map(c=>c.amount):g.cands.map(c=>nach(c.amount))):null;'
            # selbst abgezogener Skonto (nur offerten-lesen kennt ihn): die Rechnung der App mit den gelesenen Werten
            'try{g.skoSelf=qCalc({amount:g.amount,rabatt:g.rabatt||0,skonto:g.skonto||0,spesen:g.spesen||0,mwst:g.mwst,netEx:g.netEx,mwB:g.mwB,totIn:g.totIn,skoInTot:g.skoInTot,skoFr:g.skoFr}).skoSelf;}catch(e){}'
            'return {lines,g};};')


async def lesen_alle(ref, pdfs):
    pdfjs, worker = git(ref, "vendor/pdf.min.js"), git(ref, "vendor/pdf.worker.min.js")
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page()

        async def route(r):
            u = r.request.url
            if u.endswith("/ref/vendor/pdf.min.js"):
                await r.fulfill(body=pdfjs, content_type="text/javascript")
            elif u.endswith("/ref/vendor/pdf.worker.min.js"):
                await r.fulfill(body=worker, content_type="text/javascript")
            else:
                await r.fulfill(body="<!doctype html><title>Offerten</title>", content_type="text/html")
        await pg.route("**/*", route)
        await pg.goto("http://offerten.test/")
        await pg.add_script_tag(content=leselogik(ref))
        out = {}
        for f in pdfs:
            b64 = base64.b64encode(open(f, "rb").read()).decode()
            out[f] = await pg.evaluate("b=>window.__lesen(b)", b64)
        await b.close()
    return out


# ---------- korrekte Werte aus der Vorlage ----------
def zahl(s):
    s = s.strip().replace("CHF", "").replace("Fr.", "").replace("%", "").strip()
    s = re.sub(r"[ '’ʼ\u00A0\u202F\u2009]", "", s).replace(".–", "").replace(",", ".")
    return float(s)


def vorlage(path):
    roh = {}
    for z in open(path, encoding="utf-8"):
        if z.startswith("#") or ":" not in z:
            continue
        k, v = z.split(":", 1)
        roh[k.strip()] = v.strip()
    w = {}
    for key, label, art in FELDER:
        if art == "wert":
            v, e = roh.get(f"{label} Wert", ""), roh.get(f"{label} Einheit (% oder CHF)", "")
            if v.lower() == "kein":
                w[key] = "kein"
            elif v:
                w[key] = (zahl(v), "%" if "%" in e or zahl(v) == 0 else "CHF" if e else "?")
        else:
            v = roh.get(label, "")
            if v.lower() == "kein":
                w[key] = "kein"
            elif v:
                w[key] = v if art == "datum" else zahl(v)
    return w


# ---------- steht der korrekte Wert im ausgelesenen Text? ----------
MONATE = ["januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"]


def zahlen_im_text(text):
    """alle Zahlen im Text, grosszügig gelesen (Schweizer, deutsches und Leerzeichen-Format)"""
    werte = set()
    for m in re.finditer(r"\d[\d '’ʼ.,\u00A0\u202F\u2009]*\d|\d", text):
        t = m.group(0).strip()
        kand = {t}
        # auch Teilstücke, falls Spalten zusammengewachsen sind
        kand.update(re.split(r"[ \u00A0\u202F\u2009]", t))
        for k in kand:
            k = k.strip(" .,")
            if not k:
                continue
            dez = re.search(r"[.,](\d{1,2})$", k)
            ganz = k[:dez.start()] if dez else k
            ganz = re.sub(r"[^\d]", "", ganz)
            if not ganz:
                continue
            werte.add(float(ganz + ("." + dez.group(1) if dez else "")))
    return werte


def daten_im_text(text):
    d = set()
    for a, b_, c in re.findall(r"(\d{1,2})\.(\d{1,2})\.(\d{2,4})", text):
        d.add((int(a), int(b_), int(c) + (2000 if len(c) == 2 else 0)))
    for c, b_, a in re.findall(r"(\d{4})-(\d{2})-(\d{2})", text):
        d.add((int(a), int(b_), int(c)))
    for a, mon, c in re.findall(r"(\d{1,2})\.\s*([A-Za-zäÄ]+)\s+(\d{4})", text):
        if mon.lower() in MONATE:
            d.add((int(a), MONATE.index(mon.lower()) + 1, int(c)))
    return d


def im_text(key, soll, text):
    if key == "datum":
        m = re.match(r"(\d{1,2})\.(\d{1,2})\.(\d{4})", soll)
        return bool(m) and (int(m[1]), int(m[2]), int(m[3])) in daten_im_text(text)
    v = soll[0] if isinstance(soll, tuple) else soll
    return any(abs(v - z) < 0.005 for z in zahlen_im_text(text))


# ---------- was die App gelesen hat ----------
def gelesen(key, g):
    if key == "skoselbst":
        return g.get("skoSelf")
    if key == "mwst":
        return g.get("mwB")
    if key == "total":
        return g.get("totIn")
    if key == "brutto":
        if g.get("cands") and g.get("candsFor") != "netEx":
            return ("auswahl", [c["amount"] for c in g["cands"]])
        return g.get("amount")
    if key == "betrag":
        if g.get("nachCands"):
            return ("auswahl", g["nachCands"])
        return g.get("nach")
    if key == "rabatt" and g.get("rabatt") is not None:
        return (g["rabatt"], "%")
    if key == "skonto" and g.get("skonto") is not None:
        return (g["skonto"], "%")
    return None


KURZ = {"brutto": "a) Brutto vor Rabatt", "betrag": "b) Total exkl. nach Abzug", "skoselbst": "Skonto selbst abgezogen"}


def zeig(v):
    if v is None:
        return "nichts"
    if v == "kein":
        return "kein"
    if isinstance(v, tuple) and v and v[0] == "auswahl":
        return "Auswahl: " + ", ".join(f"{x:,.2f}".replace(",", "'") for x in v[1])
    if isinstance(v, tuple):
        return f"{v[0]:g} {v[1]}" if v[1] == "%" else f"CHF {v[0]:,.2f}".replace(",", "'")
    if isinstance(v, (int, float)):
        return f"{v:,.2f}".replace(",", "'")
    return str(v)


def gleich(soll, ist):
    if isinstance(soll, tuple):
        return isinstance(ist, tuple) and ist[1] == soll[1] and abs(ist[0] - soll[0]) < 0.005
    return isinstance(ist, (int, float)) and abs(ist - soll) < 0.005


RICHTIG, FALSCH, NICHT, AUSWAHL, OFFEN = "richtig", "falsch", "nicht gelesen", "zur Auswahl angeboten", "noch nicht eingeteilt"
KATEGORIEN = [RICHTIG, FALSCH, NICHT, AUSWAHL]
ZEICHEN = {RICHTIG: "✓", FALSCH: "✗ falsch", NICHT: "· nicht gelesen", AUSWAHL: "? Auswahl", OFFEN: "! Auswahl ohne richtigen"}


def bewerten(key, soll, res, fassung=""):
    """Kategorie eines Feldes und, ausser bei richtig und Auswahl, die Ursache (Auslesen oder Bestimmen)"""
    g, text = res.get("g", {}), "\n".join(res.get("lines", []))
    ist = gelesen(key, g)
    urs = lambda: "Bestimmen" if soll != "kein" and im_text(key, soll, text) else ("Bestimmen" if soll == "kein" else "Auslesen")
    if isinstance(ist, tuple) and ist and ist[0] == "auswahl":
        if soll != "kein" and not isinstance(soll, tuple) and any(abs(x - soll) < 0.005 for x in ist[1]):
            return AUSWAHL, ""
        return OFFEN, urs()
    if isinstance(soll, tuple) and abs(soll[0]) < 0.005:  # 0 % oder 0 CHF: die App liest nichts oder 0
        return (RICHTIG, "") if ist is None or (isinstance(ist, tuple) and abs(ist[0]) < 0.005) else (FALSCH, "Bestimmen")
    if soll == "kein":
        return (RICHTIG, "") if ist is None else (FALSCH, "Bestimmen")
    if ist is None:
        if key in OHNE_REGEL and not (fassung == "offerten-lesen" and key in ("mwst", "total", "skoselbst")):
            return NICHT, "keine Regel in der App, Wert steht " + ("im Text" if im_text(key, soll, text) else "nicht im Text")
        return NICHT, urs()
    return (RICHTIG, "") if gleich(soll, ist) else (FALSCH, urs())


async def main():
    subprocess.run(["git", "-C", REPO, "fetch", "-q", "origin"], check=False)
    pdfs = sorted(glob.glob(os.path.join(HERE, "*.pdf")))
    if not pdfs:
        sys.exit("Keine Offerten in tests/offerten/.")
    erg = {}
    for name, ref in FASSUNGEN:
        erg[name] = await lesen_alle(ref, pdfs)
        od = os.path.join(HERE, "ausgabe", name)
        os.makedirs(od, exist_ok=True)
        for f, r in erg[name].items():
            open(os.path.join(od, os.path.basename(f)[:-4] + ".txt"), "w", encoding="utf-8").write(
                "\n".join(r.get("lines", [])) or "(kein Text: pdf.js liefert aus diesem PDF keinen Text)")

    zaehl = {n: {} for n, _ in FASSUNGEN}
    proFeld = {}
    stand = {}
    fehler = []
    offen = []
    for f in pdfs:
        base = os.path.basename(f)[:-4]
        vp = os.path.join(HERE, base + ".werte.txt")
        soll = vorlage(vp) if os.path.exists(vp) else {}
        if not soll:
            offen.append(base)
        print(f"\n{base}")
        print(f"  {'Feld':<28}{'erwartet':<20}" + "".join(f"{n:<30}" for n, _ in FASSUNGEN))
        for key, label, _ in FELDER:
            s = soll.get(key)
            zeile = f"  {KURZ.get(key, label.split(' (')[0]):<28}{zeig(s) if s is not None else '(leer)':<20}"
            for n, _ in FASSUNGEN:
                res = erg[n][f]
                ist = gelesen(key, res.get("g", {}))
                if s is None:
                    zeile += f"{zeig(ist):<30}"
                    continue
                wort, ursache = bewerten(key, s, res, n)
                stand[(base, key, n)] = (wort, zeig(ist))
                zaehl[n][wort] = zaehl[n].get(wort, 0) + 1
                zeile += f"{(zeig(ist) + '  ' + ZEICHEN[wort])[:29]:<30}"
                if wort != RICHTIG:
                    fehler.append((n, base, KURZ.get(key, label.split(" (")[0]), zeig(s), zeig(ist), wort, ursache))
                proFeld.setdefault((n, key), {}).setdefault(wort, 0)
                proFeld[(n, key)][wort] += 1
            print(zeile)

    print("\n================ Übersicht ================")
    print(f"  {'':<28}" + "".join(f"{n:<16}" for n, _ in FASSUNGEN))
    for w in KATEGORIEN + ([OFFEN] if any(zaehl[n].get(OFFEN) for n, _ in FASSUNGEN) else []):
        print(f"  {w:<28}" + "".join(f"{zaehl[n].get(w, 0):<16}" for n, _ in FASSUNGEN) + ("  ← gefährlich: still übernommen" if w == FALSCH else ""))
    print(f"  {'Werte gezählt':<28}" + "".join(f"{sum(zaehl[n].values()):<16}" for n, _ in FASSUNGEN))
    print("\n================ Pro Feld (richtig von gezählt) ================")
    print(f"  {'':<28}" + "".join(f"{n:<30}" for n, _ in FASSUNGEN))
    for key, label, _ in FELDER:
        z = ""
        for n, _ in FASSUNGEN:
            d = proFeld.get((n, key), {})
            tot = sum(d.values())
            rest = ", ".join(f"{d[w]} {w}" for w in [FALSCH, NICHT, AUSWAHL, OFFEN] if d.get(w))
            z += f"{(f'{d.get(RICHTIG, 0)} von {tot}' + (f' ({rest})' if rest else '')) if tot else 'nicht gezählt':<30}"
        print(f"  {KURZ.get(key, label.split(' (')[0]):<28}" + z)
    for w in [FALSCH, NICHT, OFFEN, AUSWAHL]:
        liste = [x for x in fehler if x[5] == w]
        if not liste:
            continue
        print(f"\n================ {w} ================")
        if w != AUSWAHL:
            print("  (Ursache: Auslesen = Wert steht nicht im Text aus dem PDF · Bestimmen = Wert steht im Text, andere oder keine Wahl)")
        for n, base, feld, s, ist, wort, urs in liste:
            print(f"  [{n}] {base} · {feld}: erwartet {s}, gelesen {ist}" + (f" · {urs}" if urs else ""))
    # pro Offerte: was sich gegenüber main und test-feedback verbessert oder verschlechtert hat
    RANG = {RICHTIG: 3, AUSWAHL: 2, NICHT: 1, OFFEN: 1, FALSCH: 0}
    neu = FASSUNGEN[-1][0]
    if any(k[2] == neu for k in stand):
        print(f"\n================ {neu}: besser oder schlechter, pro Offerte ================")
        for f in pdfs:
            base = os.path.basename(f)[:-4]
            zeilen = []
            for key, label, _ in FELDER:
                if (base, key, neu) not in stand:
                    continue
                w3, ist3 = stand[(base, key, neu)]
                for alt in [n for n, _ in FASSUNGEN[:-1]]:
                    w0, ist0 = stand[(base, key, alt)]
                    if RANG[w3] != RANG[w0] or (w3 != w0):
                        richtung = "besser" if RANG[w3] > RANG[w0] else "schlechter" if RANG[w3] < RANG[w0] else "anders"
                        zeilen.append(f"    {KURZ.get(key, label.split(' (')[0])} gegenüber {alt}: {richtung} ({w0}: {ist0}  →  {w3}: {ist3})")
            if zeilen:
                print("  " + base)
                print("\n".join(zeilen))
    if offen:
        print("\nNoch ohne korrekte Werte (Vorlage leer): " + ", ".join(offen))

asyncio.run(main())
