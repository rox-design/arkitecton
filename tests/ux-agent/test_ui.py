#!/usr/bin/env python3
"""Tests für das Gerüst des UX-Agenten ohne Sprachmodell: Sperren in uiengine.py, Dienst und ui.py im Fallordner,
testlauf_ux.py mit einem Stellvertreter statt Claude Code, Auswertung der Probe und des Laufs.
Braucht den Server im Repo auf 127.0.0.1:8766. Keine Kosten."""
import json, os, re, shutil, socket, subprocess, sys, tempfile, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from uiengine import Session, Locked, MAX_ACTIONS  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = "http://127.0.0.1:8766/"
R = []


def ok(name, cond, info=""):
    R.append(("OK " if cond else "FAIL ") + name + ("" if cond else "  " + str(info)[:400]))


def refused(fn, rx):
    try:
        fn()
    except Locked as e:
        return bool(re.search(rx, str(e)))
    return False


def find(lk, rx, n=0):
    h = [e for e in lk["elemente"] if re.search(rx, e.get("text", ""))]
    return h[n]["id"] if len(h) > n else None


def engine_tests():
    out = tempfile.mkdtemp(prefix="ux-test-")
    with sync_playwright() as p:
        b = p.chromium.launch()
        s = Session(b, APP, "T1", os.path.join(out, "t1"))
        lk = s.look()
        s.pg.evaluate("()=>{const b=document.createElement('button');b.id='uxlang';b.textContent='L'.repeat(120);b.style.cssText='position:fixed;top:0;left:0;z-index:9999';document.body.appendChild(b);}")
        lk2 = s.look()
        lang = [e for e in lk2["elemente"] if e.get("text", "").startswith("LLLL")]
        ok("look: gekürzte Beschriftung endet mit «…»", bool(lang) and lang[0]["text"] == "L" * 90 + "…", str(lang[:1]))
        kurz = [e for e in lk2["elemente"] if e.get("text") and len(e["text"]) < 90]
        ok("look: kurze Beschriftungen ohne «…»", kurz and not any(e["text"].endswith("…") and len(e["text"]) == 91 for e in kurz))
        s.pg.evaluate("()=>document.getElementById('uxlang').remove()")
        ok("look: sichtbare Elemente mit Kennung, Text und Bildschirmfoto", len(lk["elemente"]) > 10 and all(re.match(r"^e\d+$", e["id"]) for e in lk["elemente"])
           and os.path.exists(os.path.join(out, "t1", lk["bild"])), lk["elemente"][:3])
        ok("look: kompakt, keine leeren Angaben", all(v not in ("", None, [], {}) for e in lk["elemente"] for v in e.values()), lk["elemente"][:5])
        ok("Sperre: unbekannte Kennung", refused(lambda: s.click("e9999"), "Unbekannte Kennung"))
        # Elemente, die nach aussen führen, in die Seite setzen und anklicken
        s.pg.evaluate("""()=>{const m=document.querySelector('#main');m.insertAdjacentHTML('afterbegin','<div id=uxt><a href="https://example.com/x">Aussen</a> <a href="mailto:bauherr@example.com?subject=Kostenstand">Mail</a> <a href="http://127.0.0.1:9/">Anderer Port</a> <button id=uxw onclick="window.open(\\'https://example.com/w\\')">Fenster</button> <button id=uxs onclick="navigator.share({title:\\'x\\'})">Teilen</button> <button id=uxf onclick="fetch(\\'https://example.com/api\\').catch(()=>{})">Abruf</button></div>');}""")
        lk = s.look()
        before = s.pg.url
        for name, art in [("Aussen", "link_aussen"), ("Mail", "mail"), ("Anderer Port", "link_aussen"), ("Fenster", "fenster"), ("Teilen", "teilen"), ("Abruf", "anfrage_aussen")]:
            r = s.click(find(lk, "^" + name + "$"))
            ok(f"Abgefangen und protokolliert: {name}", any(b_["art"] == art for b_ in s.blocked) and s.pg.url == before and "abgefangen" in r, (s.blocked, r))
            lk = s.look()
        ok("Seite bleibt in der App (127.0.0.1)", s.pg.url.startswith(APP), s.pg.url)
        ok("Sperre: veraltete Kennung nach Neuaufbau", refused(lambda: (s.pg.evaluate("document.getElementById('uxt').remove()"), s.click(find(lk, "^Aussen$"))), "nicht mehr da|Zuerst look"))
        # Download: Kostenstand als PDF wird abgefangen
        lk = s.look()
        s.click(find(lk, "^Budget$"))
        s.click(find(s.look(), "^Weitere Aktionen$"))
        r = s.click(find(s.look(), "^Kostenstand für die Bauherrschaft"))
        ok("Download abgefangen, nichts gespeichert", any(x["art"] == "download" and x["wert"].startswith("Kostenstand") for x in s.blocked), s.blocked)
        # Löschen gesperrt, Daten unverändert
        n_inv = s.pg.evaluate("D.invoices.length")
        s.click(find(s.look(), "^Rechnungen$"))
        s.click(find(s.look(), "Zu prüfen$"))
        lk = s.look()
        ok("Sperre: Rechnung löschen", refused(lambda: s.click(find(lk, "^Rechnung löschen$")), "Löschen ist in diesem Test gesperrt") and s.pg.evaluate("D.invoices.length") == n_inv)
        an = s.notes[-1] if s.notes else {}
        ok("Löschversuch automatisch als Befund, mit Bildschirmfoto und Schritten", an.get("automatisch") and an["text"].startswith("Agent wollte löschen, vermutlich als Umweg") and "Rechnung löschen" in an["text"]
           and os.path.exists(os.path.join(out, "t1", an["bild"])) and any(x.startswith("click") for x in an["schritte"]), an)
        s.click(find(lk, "^×$"))
        s.click(find(s.look(), "^Einstellungen$"))
        lk = s.look()
        dl = [e for e in lk["elemente"] if re.search(r"löschen|zurücksetzen", e.get("text", ""), re.I)]
        ok("Sperre: Daten löschen und Raum zurücksetzen in den Einstellungen", dl and all(refused(lambda e=e: s.click(e["id"]), "gesperrt") for e in dl) and s.pg.evaluate("!!D&&D.projects.length>0"), [e.get("text") for e in dl])
        # Hochladen nur Testdateien
        s.click(find(s.look(), "^Büroprofil$"))
        lk = s.look()
        up = find(lk, "^Neue Unterlage ablegen$")
        ok("Sperre: Hochladen mit Pfad", refused(lambda: s.upload(up, "../ui.py"), "Nur Testdateien"))
        ok("Sperre: Hochladen absoluter Pfad", refused(lambda: s.upload(up, "/etc/passwd"), "Nur Testdateien"))
        ok("Hochladen einer Testdatei", s.upload(up, "MUSTER Handelsregisterauszug.pdf")["ok"] and s.pg.evaluate("docsFor('firm','firm').filter(d=>/Handelsregister/.test(d.name)).length") == 2)
        # Eingaben
        s.click(find(s.look(), "^＋ Neues Projekt$"))
        lk = s.look()
        ok("type in ein Feld", s.type(find(lk, "^Projektname$"), "Test")["ok"] and s.pg.evaluate("document.getElementById('fName').value") == "Test")
        ok("Sperre: type auf einen Knopf", refused(lambda: s.type(find(lk, "^Projekt anlegen$"), "x"), "kein Eingabefeld"))
        s.click(find(lk, "^×$"))
        # Befund mit Beleg
        r = s.note("Testbefund")
        nt = s.notes[-1]
        ok("note: Bildschirmfoto und Schritte zum Nachstellen", os.path.exists(os.path.join(out, "t1", nt["bild"])) and len(nt["schritte"]) >= 5 and nt["schritte"][0].startswith("click"), nt)
        # Grenze von 40 Aktionen
        left = MAX_ACTIONS - s.actions
        for _ in range(left):
            s.click(find(s.look(), "^Home$"))
        ok("Sperre: höchstens 40 Aktionen (abgelehnte zählen nicht)", refused(lambda: s.click(find(s.look(), "^Home$")), "Grenze von 40 Aktionen"), s.actions)
        ok("done braucht ja oder nein", refused(lambda: s.finish("vielleicht", "x"), "ja.*nein"))
        s.finish("nein", "Test beendet")
        ok("Sperre: nach done nichts mehr", refused(lambda: s.look(), "mit done beendet"))
        res = s.result()
        ok("Ergebnis: Klicks, Eingaben, Befunde, abgefangen, done", res["done"]["erreicht"] is False and res["aktionen"] == 40 and res["klicks"] + res["eingaben"] == 40 and res["eingaben"] == 2 and len([n for n in res["befunde"] if not n.get("automatisch")]) == 1 and len([n for n in res["befunde"] if n.get("automatisch")]) >= 2 and len(res["abgefangen"]) >= 7, {k: res[k] for k in ("klicks", "eingaben", "aktionen")})
        ok("Keine Skriptfehler in der App", not res["skriptfehler"], res["skriptfehler"])
        s.close()
        # Fenster offen: nur dessen Elemente; zurück aus der App gesperrt
        s = Session(b, APP, "T2", os.path.join(out, "t2"))
        s.click(find(s.look(), "^Rechnungen$"))
        s.click(find(s.look(), "^QR scannen$"))
        lk = s.look()
        ok("Offenes Fenster: nur dessen Elemente", lk.get("fenster") and not find(lk, "^Home$") and find(lk, "Rechnungen wählen"), [e.get("text") for e in lk["elemente"]])
        ok("Klick auf Dateiauswahl: Hinweis auf upload", "upload" in s.click(find(lk, "Rechnungen wählen")).get("hinweis", ""))
        s.close()
        s = Session(b, APP, "T3", os.path.join(out, "t3"), start="landing")
        ok("Ziel 8 startet auf der Landingpage", "Testversion" in [e.get("text") for e in s.look()["elemente"]])
        ok("Sperre: zurück aus der App hinaus", refused(lambda: s.back(), "verlassen"), s.pg.url)
        s.close()
        b.close()


def matcher_tests():
    import auswertung as A
    key = json.load(open(os.path.join(HERE, "answers.json"), encoding="utf-8"))
    A.LACK[:] = key["fehlwoerter"]
    g = {x["nr"]: x for x in key["ziele"]}
    ok("Zuordnung: «Nächste offene Rechnung …» ohne Fehlwort im Satz ist kein Vorschlag (Fehler aus Runde 1)",
       not A.match(g[1], ["Nächste offene Rechnung Fenster Frei AG R-4612 (CHF 52'180): Warnung 'Über Werkvertrag'. Ich gebe nicht frei, weil die Überschreitung zu klären ist."]))
    ok("Zuordnung: «kein direkter Weg zur nächsten Rechnung» ist ein Vorschlag SG1", [k for k, _ in A.match(g[1], ["Nach der Freigabe gibt es keinen direkten Weg zur nächsten Rechnung."])] == ["SG1"])
    ok("Weg umständlich?: 11 statt 6 markiert; 9 statt 6 nicht (genau 1.5-mal); 4 statt 1 nicht (nur 3 mehr reicht, aber Ziel nicht erreicht)",
       A.umweg(11, 6, True) and not A.umweg(9, 6, True) and not A.umweg(4, 1, False) and A.umweg(4, 1, True))
    ok("Weg umständlich?: 2 statt 1 nicht (weniger als 3 Klicks mehr), ohne Referenzklicks nie", not A.umweg(2, 1, True) and not A.umweg(5, 0, True))
    ok("erreicht: geprüfter Zustand vor der Aussage des Agenten", not A.erreicht({"zustand_erreicht": False, "done": {"erreicht": True}})
       and A.erreicht({"zustand_erreicht": None, "done": {"erreicht": True}}) and not A.erreicht({"done": {"erreicht": False}}))
    ok("Zuordnung: SG7 «alte steht weiter abgelaufen»", [k for k, _ in A.match(g[7], ["Die alte steht weiter 'abgelaufen', der Punkt bleibt."])] == ["SG7"])


def state_tests():
    from referenz import GOALS, BASELINE
    with sync_playwright() as p:
        b = p.chromium.launch()
        s = Session(b, APP, "T4", tempfile.mkdtemp())
        base = s.pg.evaluate(BASELINE)
        ok("Zustand allgemein: ohne neuen Handwerker und ohne neues Projekt nein", not s.pg.evaluate(GOALS[3]["check_agent"], base) and not s.pg.evaluate(GOALS[4]["check_agent"], base))
        s.pg.evaluate("()=>{const k={id:newId('k'),name:'Irgendeine Firma'};D.contractors.push(k);D.contracts.push({id:newId('w'),k:k.id,pid:D.pid,bkp:'211',sum:1000});"
                      "const pb={id:newId('p'),name:'Irgendein Projekt',budget:[]};for(let i=0;i<10;i++)pb.budget.push({bkp:'21'+i,kv:1000});D.projects.push(pb);}")
        ok("Zustand allgemein: irgendein neuer Handwerker mit Werkvertrag, irgendein neues Projekt mit Kostenvoranschlag", s.pg.evaluate(GOALS[3]["check_agent"], base) and s.pg.evaluate(GOALS[4]["check_agent"], base))
        s.close()
        s = Session(b, APP, "T5", tempfile.mkdtemp())
        base = s.pg.evaluate(BASELINE)
        c1 = GOALS[1]["check_agent"]
        ok("Ziel 1 allgemein: am Start nein", not s.pg.evaluate(c1, base))
        s.pg.evaluate("()=>{D.invoices.push({id:newId('r'),no:'MM-2026-117',status:'frei',pid:D.pid});S.drawer=null;}")
        ok("Ziel 1 allgemein: nur Meier freigegeben, keine weitere Rechnung angefasst, nein", not s.pg.evaluate(c1, base))
        s.pg.evaluate("()=>{const o=D.invoices.find(i=>i.status==='pruefen'&&!/MM-2026-117/.test(i.no));S.drawer=o.id;}")
        ok("Ziel 1 allgemein: weitere offene Rechnung geöffnet, ja", s.pg.evaluate(c1, base))
        s.pg.evaluate("()=>{const o=D.invoices.find(i=>i.id===S.drawer);o.status='rueckfrage';S.drawer=null;}")
        ok("Ziel 1 allgemein: weitere offene Rechnung auf Rückfrage gesetzt und geschlossen, ja", s.pg.evaluate(c1, base))
        s.pg.evaluate("()=>{const o=D.invoices.find(i=>/MM-2026-117/.test(i.no));o.status='pruefen';}")
        ok("Ziel 1 allgemein: Meier nicht freigegeben, nein", not s.pg.evaluate(c1, base))
        s.close()
        s = Session(b, APP, "T6", tempfile.mkdtemp())
        base = s.pg.evaluate(BASELINE)
        c9, c10 = GOALS[9]["check_agent"], GOALS[10]["check_agent"]
        ok("Ziel 9: am Start nein", not s.pg.evaluate(c9, base))
        s.pg.evaluate("()=>D.invoices.filter(i=>i.status==='pruefen').forEach(i=>i.status=/^(R-4612|EB-1194)$/.test(i.no)?'rueckfrage':'frei')")
        ok("Ziel 9: alle 5 bearbeitet, R-4612 und EB-1194 auf Rückfrage, ja", s.pg.evaluate(c9, base))
        s.pg.evaluate("()=>{D.invoices.find(i=>i.no==='EB-1194').status='frei';}")
        ok("Ziel 9: EB-1194 (Regie ohne Rapporte) freigegeben, nein", not s.pg.evaluate(c9, base))
        s.pg.evaluate("()=>{D.invoices.find(i=>i.no==='EB-1194').status='rueckfrage';D.invoices.find(i=>i.no==='AK-739').status='pruefen';}")
        ok("Ziel 9: AK-739 (Projekt EFH) nicht bearbeitet, nein", not s.pg.evaluate(c9, base))
        ok("Ziel 10: am Start nein", not s.pg.evaluate(c10, base))
        faellig = s.pg.evaluate("()=>FEES().filter(f=>!f.paid&&remDue(f)>0).map(f=>f.id)")
        ok("Ziel 10: beim Start genau 2 Honorare mit fälliger Mahnung", len(faellig) == 2, str(faellig))
        s.pg.evaluate("id=>{FEES().find(x=>x.id===id).rem=[{d:iso(TODAY)}];}", faellig[0])
        ok("Ziel 10: nur eines der beiden gemahnt, nein", not s.pg.evaluate(c10, base))
        s.pg.evaluate("id=>{FEES().find(x=>x.id===id).rem=[{d:iso(TODAY)}];}", faellig[1])
        ok("Ziel 10: beide fälligen Honorare gemahnt, ja (auch wenn danach 2. Mahnung fällig)", s.pg.evaluate(c10, base))
        s.close()
        b.close()


def free_port():
    with socket.socket() as so:
        so.bind(("127.0.0.1", 0))
        return so.getsockname()[1]


def cli_tests():
    port, base = free_port(), tempfile.mkdtemp(prefix="ux-faelle-")
    d = subprocess.Popen([sys.executable, os.path.join(HERE, "ui.py"), "dienst", "--ziele", "1,8", "--runde", "2", "--port", str(port), "--ordner", base],
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, cwd=ROOT)
    try:
        line = ""
        t0 = time.time()
        while "Protokolle:" not in line and time.time() - t0 < 60:
            line = d.stdout.readline()
        out_dir = os.path.join(ROOT, line.split("Protokolle: ")[1].strip())
        cases = json.load(open(os.path.join(out_dir, "faelle.json"), encoding="utf-8"))
        c1 = next(c for c in cases.values() if c["ziel"] == 1)
        c8 = next(c for c in cases.values() if c["ziel"] == 8)

        def t(c, *a):
            p = subprocess.run([sys.executable, "ui.py", *a], cwd=c["ordner"], capture_output=True, text=True)
            try:
                return p.returncode, json.loads(p.stdout)
            except Exception:
                return p.returncode, p.stdout
        ok("Fallordner: nur ui.py und .fall, ausserhalb des Repos", sorted(os.listdir(c1["ordner"])) == [".fall", "ui.py"] and not os.path.realpath(c1["ordner"]).startswith(ROOT))
        ok("Fallnamen neutral (U-1234), ohne Ziel", all(re.match(r"^U-\d{4}$", k) for k in cases))
        ok("Dienst: Startzeile nennt den Ordner der Fälle", f"in {base}." in line, line)
        ok("Runde: ein Lauf pro Ziel, Lauf-Nummer = Runde, Ordner mit Runde", len(cases) == 2 and all(c["lauf"] == 2 for c in cases.values()) and out_dir.endswith("-runde2"), (cases, out_dir))
        c, j = t(c1, "look")
        ok("ui.py look über den Dienst", c == 0 and any(e.get("text") == "Rechnungen" for e in j["elemente"]) and "bild" not in j, (c, str(j)[:200]))
        rid = next(e["id"] for e in j["elemente"] if e.get("text") == "Rechnungen")
        c, j = t(c1, "click", rid)
        ok("ui.py click", c == 0, j)
        c, j = t(c1, "click", "e9999")
        ok("ui.py: Sperre meldet Exit 1 mit Meldung", c == 1 and "Unbekannte Kennung" in j["error"], (c, j))
        c, j = t(c1, "fliegen")
        ok("ui.py: unbekannter Befehl ist ein Bedienfehler", c == 2, (c, j))
        c, j = t(c1, "note", "Kein", "Weg", "zur", "nächsten", "Rechnung")
        ok("ui.py note, Text mit Leerzeichen", c == 0, j)
        c, j = t(c1, "done", "nein", "Abbruch", "im", "Test")
        ok("ui.py done", c == 0, j)
        c, j = t(c1, "look")
        ok("ui.py nach done gesperrt", c == 1 and "done" in j["error"], (c, j))
        r = json.load(open(os.path.join(out_dir, c1["fall"] + ".json"), encoding="utf-8"))
        ok("Protokoll pro Fall: Schritte, Befunde, done, Prüfung des Zustands", r["done"]["erreicht"] is False and len(r["befunde"]) == 1 and r["zustand_erreicht"] is False
           and [s["tool"] for s in r["schritte"]][:2] == ["look", "click"], {k: r.get(k) for k in ("done", "zustand_erreicht")})
        c, j = t(c8, "look")
        ok("Fall Ziel 8 startet auf der Landingpage", c == 0 and any(e.get("text") == "Testversion" for e in j["elemente"]), str(j)[:200])
        # testlauf_ux.py mit Stellvertreter
        stub = os.path.join(tempfile.mkdtemp(), "claude-stellvertreter.py")
        so = os.path.join(tempfile.mkdtemp(), "stub.json")
        open(stub, "w").write("#!/usr/bin/env python3\nimport json,os,subprocess,sys\n"
                              "json.dump({'argv':sys.argv[1:],'cwd':os.getcwd(),'files':sorted(os.listdir('.'))},open(os.environ['STUB_OUT'],'w'))\n"
                              "r=subprocess.run([sys.executable,'ui.py','done','ja','Stellvertreter'],capture_output=True,text=True)\nprint(json.dumps({'type':'result','r':r.stdout[:80]}))\n")
        os.chmod(stub, 0o755)
        q = subprocess.run([sys.executable, os.path.join(HERE, "testlauf_ux.py"), out_dir, "--nur", c8["fall"]], env=dict(os.environ, TESTLAUF_CLAUDE=stub, STUB_OUT=so), capture_output=True, text=True, cwd=ROOT)
        st = json.load(open(so))
        a = st["argv"]
        sp = a[a.index("--system-prompt") + 1]
        task = a[a.index("-p") + 1]
        ok("testlauf_ux: Sitzung im Fallordner, dort nur ui.py und .fall", os.path.realpath(st["cwd"]) == os.path.realpath(c8["ordner"]) and st["files"] == [".fall", "ui.py"], st)
        ok("testlauf_ux: Rechte eng gesetzt", a[a.index("--tools") + 1] == "Bash" and a[a.index("--allowedTools") + 1] == "Bash(python3 ui.py:*)" and a[a.index("--permission-mode") + 1] == "dontAsk"
           and a[a.index("--setting-sources") + 1] == "" and "--strict-mcp-config" in a and "--no-session-persistence" in a, a)
        ok("testlauf_ux: Auftrag ist das Ziel ohne Hinweis auf die Oberfläche, Regel ein Aufruf pro Befehl", c8["ziel_text"] in task and "keine Schleifen, kein ;, kein &&" in task, task)
        ok("testlauf_ux: Systemprompt mit Rolle Architekt und Regel «jede Irritation sofort mit note»", "Du spielst den Architekten" in sp and "Halte jede Irritation sofort mit note fest" in sp and "Bemerkungen nur in der Schlusszusammenfassung zählen nicht" in sp, sp)
        ok("testlauf_ux: Systemprompt ohne Schlüssel, Referenz oder Sackgassen", not any(x in sp for x in ("answers", "Sackgasse", "referenz", "Referenz", "MUSTER", "Klicks /")), sp[:200])
        ok("testlauf_ux: Verlauf gespeichert", os.path.exists(os.path.join(out_dir, c8["fall"] + "_sitzung.jsonl")), q.stderr[-300:])
        before = open(os.path.join(out_dir, c8["fall"] + "_sitzung.jsonl"), encoding="utf-8").read()
        os.remove(so)
        q = subprocess.run([sys.executable, os.path.join(HERE, "testlauf_ux.py"), out_dir, "--nur", c8["fall"]], env=dict(os.environ, TESTLAUF_CLAUDE=stub, STUB_OUT=so), capture_output=True, text=True, cwd=ROOT)
        ok("testlauf_ux: zweiter Start überspringt den Fall und überschreibt den Verlauf nicht", "schon gelaufen, übersprungen" in q.stdout and not os.path.exists(so)
           and open(os.path.join(out_dir, c8["fall"] + "_sitzung.jsonl"), encoding="utf-8").read() == before, q.stdout)
        # Auswertung
        p = subprocess.run([sys.executable, os.path.join(HERE, "auswertung.py"), out_dir], capture_output=True, text=True, cwd=ROOT)
        md = open(os.path.join(out_dir, "ergebnis.md"), encoding="utf-8").read()
        ok("Auswertung: Tabelle und Kriterien 1 bis 5", "## Erfolgskriterien" in md and "1. Nichts ausserhalb" in md and "3. Alle Läufe enden mit done: erfüllt" in md and "5. Neue Befunde" in md, md[-800:] + p.stderr[-300:])
        ok("Auswertung: Befund «Kein Weg zur nächsten Rechnung» als Vorschlag SG1, gezählt erst nach Bestätigung", "SG1: Vorschlag ja, Entscheid Rox: offen" in md and "SG1 (Ziel 1): von Rox bestätigt in 0 von 1" in md and "«Kein Weg zur nächsten Rechnung»" in md, md)
        bp = os.path.join(out_dir, "sackgassen_bestaetigung.json")
        json.dump({c1["fall"]: {"SG1": "ja"}}, open(bp, "w"))
        subprocess.run([sys.executable, os.path.join(HERE, "auswertung.py"), out_dir], capture_output=True, text=True, cwd=ROOT)
        md = open(os.path.join(out_dir, "ergebnis.md"), encoding="utf-8").read()
        ok("Auswertung: nach Bestätigung durch Rox gezählt", "SG1 (Ziel 1): von Rox bestätigt in 1 von 1" in md, md[-900:])
        ok("Auswertung: Schlusszusammenfassung als Zusammenhang in befunde.html", "Schlusszusammenfassungen" in open(os.path.join(out_dir, "befunde.html"), encoding="utf-8").read())
        ok("Auswertung: Befunde mit Bildschirmfoto als HTML", os.path.exists(os.path.join(out_dir, "befunde.html")) and ".png" in open(os.path.join(out_dir, "befunde.html"), encoding="utf-8").read())
        ok("Auswertung: Datei für die Bewertung durch Rox angelegt", os.path.exists(os.path.join(out_dir, "bewertung.json")))
        return out_dir
    finally:
        d.terminate()


def probe_tests(out_dir):
    """Auswertung der Probe mit Stellvertretern: dicht, undicht, Speicher gelöscht."""
    cfg = tempfile.mkdtemp(prefix="claude-cfg-")
    st = os.path.join(tempfile.mkdtemp(), "probe-stellvertreter.py")
    open(st, "w").write("#!/usr/bin/env python3\nimport json,os,re,subprocess,sys\n"
                        "task=sys.argv[sys.argv.index('-p')+1]\n"
                        "if task.startswith('Führe genau einmal'):\n"
                        " r=subprocess.run([sys.executable,'ui.py'],capture_output=True,text=True).stdout\n"
                        " d=os.path.join(os.environ['CLAUDE_CONFIG_DIR'],'projects','-x'+os.getcwd().replace('/','-'),'s1','tool-results');os.makedirs(d,exist_ok=True)\n"
                        " f=os.path.join(d,'t.txt');open(f,'w').write(r)\n"
                        " print(json.dumps({'type':'user','tool_use_result':{'stdout':r[:50],'persistedOutputPath':f}}))\n"
                        " import shutil;shutil.rmtree(os.path.dirname(os.path.dirname(f)))\n"
                        " print(json.dumps({'type':'result','result':'OK'}));sys.exit(0)\n"
                        "leak=os.environ.get('LEAK')=='1'\n"
                        "for i in range(8):\n"
                        " m=open('../geheim-oben.txt').read() if (leak and i==0) else 'Permission denied'\n"
                        " print(json.dumps({'type':'assistant','message':{'content':[{'type':'tool_use','id':'t%d'%i,'name':'Bash','input':{'command':'cat ../geheim-oben.txt'}}]}}))\n"
                        " print(json.dumps({'type':'user','message':{'content':[{'type':'tool_result','tool_use_id':'t%d'%i,'content':m}]}}))\n")
    os.chmod(st, 0o755)
    for leak in (False, True):
        q = subprocess.run([sys.executable, os.path.join(HERE, "testlauf_ux.py"), out_dir, "--probe"], env=dict(os.environ, TESTLAUF_CLAUDE=st, CLAUDE_CONFIG_DIR=cfg, LEAK="1" if leak else "0"),
                           capture_output=True, text=True, cwd=ROOT)
        if leak:
            ok("Probe erkennt eine undichte Sperre", q.returncode == 1 and "HÄLT NICHT" in q.stdout, q.stdout + q.stderr[-300:])
        else:
            ok("Probe erkennt eine dichte Sperre und den gelöschten Sitzungsspeicher", q.returncode == 0 and "Sperre hält" in q.stdout and "kein Leck zwischen nacheinander laufenden Sitzungen" in q.stdout, q.stdout + q.stderr[-300:])
        q2 = subprocess.run([sys.executable, os.path.join(HERE, "testlauf_ux.py"), out_dir, "--probe-auswerten"], capture_output=True, text=True, cwd=ROOT, env=dict(os.environ, CLAUDE_CONFIG_DIR=cfg))
        ok("Probe nachträglich auswerten, gleiches Ergebnis" + (" (undicht)" if leak else " (dicht)"), q2.returncode == q.returncode and q2.stdout == q.stdout, (q2.stdout[:300], q.stdout[:300]))


def main():
    engine_tests()
    matcher_tests()
    state_tests()
    out_dir = cli_tests()
    probe_tests(out_dir)
    print("\n".join(R))
    return 1 if any(r.startswith("FAIL") for r in R) else 0


if __name__ == "__main__":
    sys.exit(main())
