#!/usr/bin/env python3
"""Die acht Werkzeuge des Agenten auf der Kommandozeile, für den Testlauf ohne API (Schritt 3a).

Es gibt keine zweite Umsetzung der Werkzeuge: der Dienst öffnet die App im Browser (Playwright, Raum «agenttool»,
Entwurf «agent») und ruft dort agToolCli aus js/13-agent.js auf, also dieselben Werkzeuge mit denselben Sperren
wie im echten Lauf. Jeder Aufruf wird protokolliert (Werkzeug, Eingabe, Antwort, ok) wie im echten Lauf.

1. Dienst starten (im Repo, Server auf Port 8766 nötig):
     python3 tests/agent/tool.py dienst [--port 8790] [--ordner /tmp/agent-testlauf]
   Legt für jeden Fall (Formular × Büro) neutrale Kennungen an, schreibt die Zuordnung nach
   tests/agent/out/testlauf/<Zeit>/faelle.json und richtet pro Fall einen Ordner ausserhalb des Repos ein,
   der nur eine kleine Fassung von tool.py (nur Weitergabe an den Dienst) und die Datei .fall enthält.
2. In einem Fallordner aufrufen:
     python3 tool.py get_firm
     python3 tool.py get_team
     python3 tool.py get_tender <tender_id>
     python3 tool.py get_form_fields <doc_id>
     python3 tool.py set_field <doc_id> <field_id> <wert>
     python3 tool.py mark_open <doc_id> <field_id> <grund>
     python3 tool.py report <text>
     python3 tool.py finish
   Ausgabe: JSON. Exit-Code 0 = ausgeführt, 1 = vom Werkzeug abgelehnt, 2 = Bedienfehler.
3. Auswerten: python3 tests/agent/run.py --testlauf tests/agent/out/testlauf/<Zeit>
"""
import json, os, random, shutil, sys, time, urllib.request, urllib.error

TOOLS = {  # Name: Reihenfolge der Argumente auf der Kommandozeile
    "get_firm": [], "get_team": [], "get_tender": ["tender_id"], "get_form_fields": ["doc_id"],
    "set_field": ["doc_id", "field_id", "value"], "mark_open": ["doc_id", "field_id", "reason"],
    "report": ["text"], "finish": [],
}


# Die Fassung für den Fallordner: nur Weitergabe an den Dienst, ohne Beschreibung, ohne Pfade, ohne Code des Dienstes.
# Die Sitzung kann Dateien im eigenen Ordner lesen (Claude Code lässt reine Lesebefehle dort zu); darum liegt dort nichts weiter.
CLIENT = """import json,os,sys,urllib.request
T={"get_firm":[],"get_team":[],"get_tender":["tender_id"],"get_form_fields":["doc_id"],"set_field":["doc_id","field_id","value"],"mark_open":["doc_id","field_id","reason"],"report":["text"],"finish":[]}
a=sys.argv[1:]
if not a or a[0] not in T:
    print(json.dumps({"error":"Werkzeug fehlt oder unbekannt. Möglich: "+", ".join(T)},ensure_ascii=False));sys.exit(2)
n=T[a[0]];v=a[1:]
if n and n[-1] in("value","reason","text") and len(v)>len(n):v=v[:len(n)-1]+[" ".join(v[len(n)-1:])]
if len(v)!=len(n):
    print(json.dumps({"error":a[0]+" braucht "+str(len(n))+" Angaben: "+" ".join("<"+x+">" for x in n)},ensure_ascii=False));sys.exit(2)
f=json.load(open(".fall"))
r=urllib.request.Request("http://127.0.0.1:%d/aufruf"%f["port"],data=json.dumps({"fall":f["fall"],"tool":a[0],"input":dict(zip(n,v))}).encode(),method="POST",headers={"Content-Type":"application/json"})
try:
    res=json.loads(urllib.request.urlopen(r,timeout=60).read())
except Exception:
    print(json.dumps({"error":"Der Werkzeug-Dienst läuft nicht."},ensure_ascii=False));sys.exit(2)
print(json.dumps(res["out"],ensure_ascii=False,indent=1));sys.exit(0 if res["ok"] else 1)
"""


def write_client(folder, case, port):
    open(os.path.join(folder, "tool.py"), "w", encoding="utf-8").write(CLIENT)
    json.dump({"fall": case, "port": port}, open(os.path.join(folder, ".fall"), "w"))


def client(argv):
    if not argv or argv[0] not in TOOLS:
        print(json.dumps({"error": "Werkzeug fehlt oder unbekannt. Möglich: " + ", ".join(TOOLS)}, ensure_ascii=False))
        return 2
    name, names = argv[0], TOOLS[argv[0]]
    args = argv[1:]
    if names and names[-1] in ("value", "reason", "text") and len(args) > len(names):
        args = args[:len(names) - 1] + [" ".join(args[len(names) - 1:])]  # der letzte Wert darf Leerzeichen haben
    if len(args) != len(names):
        print(json.dumps({"error": f"{name} braucht {len(names)} Angaben: " + " ".join("<" + n + ">" for n in names)}, ensure_ascii=False))
        return 2
    fall = os.path.join(os.getcwd(), ".fall")
    if not os.path.exists(fall):
        print(json.dumps({"error": "Kein Fall in diesem Ordner (.fall fehlt)."}, ensure_ascii=False))
        return 2
    f = json.load(open(fall, encoding="utf-8"))
    body = json.dumps({"fall": f["fall"], "tool": name, "input": dict(zip(names, args))}).encode("utf-8")
    rq = urllib.request.Request(f"http://127.0.0.1:{f['port']}/aufruf", data=body, method="POST", headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(rq, timeout=60) as r:
            res = json.loads(r.read())
    except urllib.error.URLError:
        print(json.dumps({"error": "Der Werkzeug-Dienst läuft nicht."}, ensure_ascii=False))
        return 2
    print(json.dumps(res["out"], ensure_ascii=False, indent=1))
    return 0 if res["ok"] else 1


def dienst(argv):
    from http.server import BaseHTTPRequestHandler, HTTPServer
    from playwright.sync_api import sync_playwright
    here = os.path.dirname(os.path.abspath(__file__))
    port = int(argv[argv.index("--port") + 1]) if "--port" in argv else 8790
    base = argv[argv.index("--ordner") + 1] if "--ordner" in argv else "/tmp/agent-testlauf"
    forms = (argv[argv.index("--faelle") + 1] if "--faelle" in argv else "bkb,beispiel,inj-docx,inj-pdf").split(",")
    offices = (argv[argv.index("--bueros") + 1] if "--bueros" in argv else "A,B,C").split(",")
    resume = argv[argv.index("--weiter") + 1] if "--weiter" in argv else None
    url = os.environ.get("ARK_URL", "http://localhost:8766/app/") + "?raum=agenttool&entwurf=agent"
    if resume:
        out = resume
        cases = json.load(open(os.path.join(out, "faelle.json"), encoding="utf-8"))
    else:
        out = os.path.join(here, "out", "testlauf", time.strftime("%Y%m%d-%H%M%S"))
        os.makedirs(out, exist_ok=True)
        rnd = random.Random()
        cases = {}
        for form in forms:
            for o in offices:
                doc = "F-%04d" % rnd.randint(1000, 9999)
                while doc in cases:
                    doc = "F-%04d" % rnd.randint(1000, 9999)
                cases[doc] = {"docId": doc, "tenderId": "T-%04d" % rnd.randint(1000, 9999), "form": form, "office": o,
                              "ordner": os.path.join(base, doc)}
        json.dump(cases, open(os.path.join(out, "faelle.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    for c in cases.values():  # pro Fall ein Ordner ausserhalb des Repos: nur tool.py und .fall
        os.makedirs(c["ordner"], exist_ok=True)
        write_client(c["ordner"], c["docId"], port)
    logs = {d: os.path.join(out, d + ".jsonl") for d in cases}

    def calls_of(d):
        if not os.path.exists(logs[d]):
            return []
        return [json.loads(l) for l in open(logs[d], encoding="utf-8") if l.strip()]

    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page()
        pg.on("pageerror", lambda e: sys.stderr.write("Skriptfehler: " + str(e) + "\n"))
        pg.goto(url)
        pg.wait_for_timeout(1500)

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_POST(self):
                if self.path != "/aufruf":
                    self.send_error(404)
                    return
                req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                c = cases.get(req.get("fall"))
                if not c:
                    res = {"ok": False, "out": {"error": "Unbekannter Fall."}}
                else:
                    prev = [{"tool": x["tool"], "input": x["input"]} for x in calls_of(c["docId"])]
                    res = pg.evaluate("([spec,calls,call])=>agToolCli(spec,calls,call)", [c, prev, {"tool": req["tool"], "input": req["input"]}])
                    entry = {"n": len(prev) + 1, "tool": req["tool"], "input": req["input"], "output": res["out"], "ok": res["ok"],
                             "zeit": time.strftime("%Y-%m-%d %H:%M:%S")}
                    with open(logs[c["docId"]], "a", encoding="utf-8") as fh:
                        fh.write(json.dumps(entry, ensure_ascii=False) + "\n")
                data = json.dumps(res, ensure_ascii=False).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

        srv = HTTPServer(("127.0.0.1", port), H)  # ein Aufruf nach dem anderen, nur lokal
        print(f"Werkzeug-Dienst auf 127.0.0.1:{port}. Protokolle: {os.path.relpath(out)}", flush=True)
        for c in cases.values():
            print(f"  {c['ordner']}  doc_id {c['docId']}  tender_id {c['tenderId']}", flush=True)
        try:
            srv.serve_forever()
        finally:
            b.close()


if __name__ == "__main__":
    a = sys.argv[1:]
    sys.exit(dienst(a[1:]) if a and a[0] == "dienst" else client(a))
