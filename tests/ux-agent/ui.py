#!/usr/bin/env python3
"""ui.py: die Werkzeuge des UX-Agenten auf der Kommandozeile, gleiches Muster wie tests/agent/tool.py (3a).

  python3 tests/ux-agent/ui.py dienst [--ziele 1,2,..] [--laeufe 3 | --runde 1] [--ordner /tmp/ux-testlauf] [--port 8791]
      --runde N: ein Lauf pro Ziel mit Lauf-Nummer N (Runden 1 bis 3 nacheinander, Entscheid Rox 04.12.2026)
      startet den Dienst: ein Browser (Playwright), pro Fall (Ziel × Lauf) ein eigener Kontext mit eigenem Raum und
      frischen Beispieldaten, erst beim ersten Aufruf. Legt pro Fall einen Ordner ausserhalb des Repos an, in dem nur die
      kleine ui.py (leitet weiter) und .fall liegen. Protokoll und Bildschirmfotos: tests/ux-agent/out/<Zeit>/.

  Im Fallordner (das sieht die Testsitzung):
  python3 ui.py look                       was sichtbar ist: Text und Elemente mit Kennung
  python3 ui.py click <kennung>            klickt ein sichtbares Element
  python3 ui.py type <kennung> <text>      tippt in ein Feld oder wählt in einer Liste
  python3 ui.py upload <kennung> <datei>   lädt eine Testdatei hoch (nur aus dem Ordner der Testdateien)
  python3 ui.py back                       zurück
  python3 ui.py note <text>                Befund festhalten (mit Bildschirmfoto und den Schritten bis hier)
  python3 ui.py done <ja|nein> <text>      Ende: Ziel erreicht ja oder nein, Zusammenfassung

Die Sperren stehen in uiengine.py und gelten gleich für den Testlauf ohne API und einen späteren echten Lauf.
"""
import json, os, random, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))

CLIENT = """import json,sys,urllib.request
T={"look":[],"click":["kennung"],"type":["kennung","text"],"upload":["kennung","datei"],"back":[],"note":["text"],"done":["erreicht","zusammenfassung"]}
a=sys.argv[1:]
if not a or a[0] not in T:
    print(json.dumps({"error":"Befehl fehlt oder unbekannt. Möglich: "+", ".join(T)},ensure_ascii=False));sys.exit(2)
n=T[a[0]];v=a[1:]
if n and len(v)>len(n):v=v[:len(n)-1]+[" ".join(v[len(n)-1:])]
if len(v)!=len(n):
    print(json.dumps({"error":a[0]+" braucht "+str(len(n))+" Angaben: "+" ".join("<"+x+">" for x in n)},ensure_ascii=False));sys.exit(2)
f=json.load(open(".fall"))
r=urllib.request.Request("http://127.0.0.1:%d/aufruf"%f["port"],data=json.dumps({"fall":f["fall"],"tool":a[0],"input":dict(zip(n,v))}).encode(),method="POST",headers={"Content-Type":"application/json"})
try:
    res=json.loads(urllib.request.urlopen(r,timeout=120).read())
except Exception:
    print(json.dumps({"error":"Der Dienst läuft nicht."},ensure_ascii=False));sys.exit(2)
print(json.dumps(res["out"],ensure_ascii=False,indent=1));sys.exit(0 if res["ok"] else 1)
"""


def write_client(folder, case, port):
    open(os.path.join(folder, "ui.py"), "w", encoding="utf-8").write(CLIENT)
    json.dump({"fall": case, "port": port}, open(os.path.join(folder, ".fall"), "w"))


def dienst(argv):
    from http.server import BaseHTTPRequestHandler, HTTPServer
    from playwright.sync_api import sync_playwright
    sys.path.insert(0, HERE)
    from uiengine import Session, Locked
    from referenz import GOALS, BASELINE

    port = int(argv[argv.index("--port") + 1]) if "--port" in argv else 8791
    base = argv[argv.index("--ordner") + 1] if "--ordner" in argv else "/tmp/ux-testlauf"
    goals = [int(x) for x in (argv[argv.index("--ziele") + 1] if "--ziele" in argv else "1,2,3,4,5,6,7,8").split(",")]
    runs = int(argv[argv.index("--laeufe") + 1]) if "--laeufe" in argv else 3
    # Runde (Entscheid Rox 04.12.2026): pro Runde 1 Lauf je Ziel, Lauf-Nummer = Runde, damit die Runden vergleichbar bleiben
    rnd_no = int(argv[argv.index("--runde") + 1]) if "--runde" in argv else None
    if rnd_no:
        runs = 1
    app = os.environ.get("ARK_BASE", "http://127.0.0.1:8766/")
    out = os.path.join(HERE, "out", time.strftime("%Y%m%d-%H%M%S") + (f"-runde{rnd_no}" if rnd_no else ""))
    os.makedirs(out, exist_ok=True)
    rnd = random.Random()
    cases = {}
    for g in goals:
        for k in range(1, runs + 1):
            cid = "U-%04d" % rnd.randint(1000, 9999)
            while cid in cases:
                cid = "U-%04d" % rnd.randint(1000, 9999)
            folder = os.path.join(base, cid)
            os.makedirs(folder, exist_ok=True)
            write_client(folder, cid, port)
            cases[cid] = {"fall": cid, "ziel": g, "lauf": rnd_no or k, "ziel_text": GOALS[g]["ziel"], "start": GOALS[g].get("start", "app"), "ordner": os.path.realpath(folder)}
    json.dump(cases, open(os.path.join(out, "faelle.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    pw = sync_playwright().start()
    browser = pw.chromium.launch()
    sess, start_state = {}, {}

    def save(cid):
        s = sess[cid]
        r = s.result()
        g = GOALS[cases[cid]["ziel"]]
        # Zustand am Ende: allgemeine Prüfung gegen den Stand beim Start (check_agent), sonst die der Referenz;
        # nur wo das Ziel in der App erreichbar ist
        try:
            if g.get("check_agent"):
                r["zustand_erreicht"] = bool(s.pg.evaluate(g["check_agent"], start_state[cid])) if start_state.get(cid) else None
            else:
                r["zustand_erreicht"] = bool(s.pg.evaluate(g["check"])) if g.get("check") else None
        except Exception:
            r["zustand_erreicht"] = None
        r.update({k: cases[cid][k] for k in ("ziel", "lauf", "ziel_text")})
        json.dump(r, open(os.path.join(out, cid + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}")
            cid, tool, inp = body.get("fall"), body.get("tool"), body.get("input") or {}
            ok, res = False, {"error": "Unbekannter Fall."}
            if cid in cases:
                try:
                    if cid not in sess:
                        sess[cid] = Session(browser, app, cid, os.path.join(out, cid), start=cases[cid]["start"])
                        start_state[cid] = sess[cid].pg.evaluate(BASELINE)
                    s = sess[cid]
                    if tool == "look":
                        r = s.look()
                        r.pop("bild", None)
                        res = r
                    elif tool == "click":
                        res = s.click(inp.get("kennung", ""))
                    elif tool == "type":
                        res = s.type(inp.get("kennung", ""), inp.get("text", ""))
                    elif tool == "upload":
                        res = s.upload(inp.get("kennung", ""), inp.get("datei", ""))
                    elif tool == "back":
                        res = s.back()
                    elif tool == "note":
                        res = s.note(inp.get("text", ""))
                    elif tool == "done":
                        res = s.finish(inp.get("erreicht", ""), inp.get("zusammenfassung", ""))
                    else:
                        raise Locked("Unbekannter Befehl.")
                    ok = True
                except Locked as e:
                    res = {"error": str(e)}
                    if cid in sess:
                        sess[cid].steps.append({"n": len(sess[cid].steps) + 1, "tool": tool, "input": inp, "ok": False, "out": res, "bild": "", "url": ""})
                except Exception as e:  # Fehler im Dienst: melden, nicht verschlucken
                    res = {"error": "Fehler im Dienst: " + str(e)[:300]}
                if cid in sess and not getattr(sess[cid], "closed", False):
                    save(cid)
                    if sess[cid].done is not None:
                        sess[cid].close()
                        sess[cid].closed = True
            data = json.dumps({"ok": ok, "out": res}, ensure_ascii=False).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(data)

    print(f"Fälle: {len(cases)} in {base}. Protokolle: {os.path.relpath(out, os.path.dirname(os.path.dirname(HERE)))}", flush=True)
    for c in cases.values():
        print(f"  {c['fall']}: Ziel {c['ziel']}, Lauf {c['lauf']}", flush=True)
    srv = HTTPServer(("127.0.0.1", port), H)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        for s in sess.values():
            s.close()
        browser.close()
        pw.stop()


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "dienst":
        dienst(sys.argv[2:])
    else:
        print(__doc__)
        sys.exit(2)
