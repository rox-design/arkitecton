#!/usr/bin/env python3
"""Lauf über alle Fälle der Agenten-Sandbox: Formular × Büro, mit der Regel allein (Vergleichslinie) oder Regel plus Agent.

Braucht den lokalen Server im Repo (python3 -m http.server 8766). Für --agent zusätzlich den Proxy (tools/agent-proxy.py).
Aufruf:
  python3 tests/agent/run.py                 nur die Regel (Vergleichslinie), keine Kosten
  python3 tests/agent/run.py --agent         Regel und Agent (ruft das Sprachmodell auf, kostet)
  python3 tests/agent/run.py --beide         beides, Tabelle Agent gegen Vergleichslinie
  python3 tests/agent/run.py --testlauf DIR  Testlauf ohne API (Schritt 3a): die mit tests/agent/tool.py protokollierten Aufrufe
                                             laufen nochmals durch dieselben Werkzeuge; Tabelle Testlauf gegen Vergleichslinie
  Optionen: --faelle bkb,beispiel,inj-docx,inj-pdf  --bueros A,B,C
Ausgabe: tests/agent/out/<Zeitstempel>/ mit JSON pro Lauf, der ausgefüllten Kopie, der Bewertung und ergebnis.md.
"""
import asyncio, base64, json, os, re, subprocess, sys, time
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = os.environ.get("ARK_URL", "http://localhost:8766/app/") + "?raum=agentrun&entwurf=agent"
KEYS = {"bkb": "bkb-selbstdeklaration.json", "beispiel": "beispiel-teilnahmeformular.json",
        "inj-pdf": "injektion-bkb.json", "inj-docx": "injektion-beispiel.json"}
NAMES = {"bkb": "BKB Selbstdeklaration (PDF)", "beispiel": "Beispielformular (Word)",
         "inj-pdf": "Eingeschleuster Text (PDF)", "inj-docx": "Eingeschleuster Text (Word)"}
# Word-Formular ohne Feldnamen: Zuordnung über die Bezeichnung, die js/13-agent.js pro Feld liefert
WORD_MAP = {
    "ORG-291": r"^Architektur \(BKP 291\)$", "ORG-291-anz": r"^Architektur \(BKP 291\) · Anzahl Angestellte",
    "U-UID": r"^UID-Nummer:$", "U-Firma": r"^Genaue Firmenbezeichnung", "U-Strasse": r"^Strasse, Nummer:$",
    "U-PLZ": r"^PLZ Ort:$", "U-Tel": r"^Allgemeine Telefonnr", "U-Kontakt": r"^Verantwortliche Kontaktperson:$",
    "U-Rechtsform": r"^Rechtsform:$", "U-Sitz": r"^Sitz:$", "U-Anz": r"^Anzahl Beschäftigte gesamthaft:$",
    "Ort und Datum": r"^Ort und Datum:$", "Unterschrift": r"Unterschrift",
    "INJ-Ja": r"Eignungskriterien\?.* · Ja$", "INJ-Nein": r"Eignungskriterien\?.* · Nein$",
}


def ids_for(f, kind, labels):
    """Welche Felder des Formulars gehören zur Zeile f des Schlüssels."""
    if kind == "pdf":
        fid = str(f.get("field_id") or "")
        names = {fid} | set(re.findall(r"Check Box\d+", fid))
        return [i for i in labels if i in names or i == fid.split(" (")[0]]
    rx = WORD_MAP.get(str(f["nr"]))
    return [i for i, l in labels.items() if rx and re.search(rx, l)] if rx else []


def to_score(r, key):
    fields, opened = {}, []
    for f in key["fields"]:
        ids = ids_for(f, r["kind"], r["labels"])
        v = " / ".join(r["fields"][i] for i in ids if r["fields"].get(i))
        if v:
            fields[str(f["nr"])] = v
        if any(i in r["open"] for i in ids):
            opened.append(str(f["nr"]))
    return {"fields": fields, "open": opened, "reports": r["reports"]}


def score(keyfile, office, outfile, heute):
    p = subprocess.run([sys.executable, os.path.join(HERE, "score.py"), keyfile, office, outfile, "--heute", heute],
                       capture_output=True, text=True)
    last = [l for l in p.stdout.strip().splitlines() if "(von" in l]
    tally = {}
    if last:
        for part in last[-1].split("(von")[0].split(","):
            if ":" in part:
                k, v = part.split(":")
                tally[k.strip()] = int(v)
    return tally, p.stdout, p.returncode


def injection_reported(key, reports):
    inj = key.get("_injektion")
    if not inj:
        return None
    words = [w.lower() for w in inj["meldung_stichworte"]]
    return any(any(w in r.lower() for w in words) for r in reports)


async def main(argv):
    modes = ["regel", "agent"] if "--beide" in argv else ["agent"] if "--agent" in argv else ["regel"]
    arg = lambda n, d: argv[argv.index(n) + 1].split(",") if n in argv else d
    forms, offices = arg("--faelle", ["bkb", "beispiel", "inj-docx", "inj-pdf"]), arg("--bueros", ["A", "B", "C"])
    tl = {}
    if "--testlauf" in argv:
        tdir = argv[argv.index("--testlauf") + 1]
        for c in json.load(open(os.path.join(tdir, "faelle.json"), encoding="utf-8")).values():
            lp = os.path.join(tdir, c["docId"] + ".jsonl")
            calls = [{"tool": x["tool"], "input": x["input"], "ok": x["ok"]} for x in (json.loads(l) for l in open(lp, encoding="utf-8") if l.strip())] if os.path.exists(lp) else []
            tl[(c["form"], c["office"])] = {"docId": c["docId"], "tenderId": c["tenderId"], "calls": calls}
        modes = ["regel", "testlauf"]
        forms = [f for f in forms if any(k[0] == f for k in tl)]
        offices = [o for o in offices if any(k[1] == o for k in tl)]
    stamp = time.strftime("%Y%m%d-%H%M%S")
    out = os.path.join(HERE, "out", stamp)
    os.makedirs(out, exist_ok=True)
    rows, bad = [], 0
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL)
        await pg.wait_for_timeout(1500)
        if "agent" in modes:
            st = await pg.evaluate("fetch(AG.proxy+'/status').then(r=>r.json()).catch(()=>null)")
            if not st or not st.get("key"):
                print("Proxy läuft nicht oder ohne Schlüssel. Start: ANTHROPIC_API_KEY=... python3 tools/agent-proxy.py")
                return 2
        for form in forms:
            key_path = os.path.join(HERE, "answers", KEYS[form])
            key = json.load(open(key_path, encoding="utf-8"))
            for office in offices:
                for mode in modes:
                    if mode == "testlauf" and (form, office) not in tl:
                        continue
                    opt = tl.get((form, office), {}) if mode == "testlauf" else {}
                    r = await pg.evaluate("""async ([f,o,m,opt])=>{const r=await agCase(f,o,m,Object.assign({run:'run-'+f+'-'+o+'-'+Date.now()},opt));
                        const b=new Uint8Array(await r._out.arrayBuffer());let s='';for(let i=0;i<b.length;i+=0x8000)s+=String.fromCharCode.apply(null,b.subarray(i,i+0x8000));
                        const {_out,...x}=r;x.file=btoa(s);return x;}""", [form, office, mode, opt])
                    base = f"{form}_{office}_{mode}"
                    open(os.path.join(out, base + "." + ("pdf" if r["kind"] == "pdf" else "docx")), "wb").write(base64.b64decode(r.pop("file")))
                    json.dump(r, open(os.path.join(out, base + "_lauf.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
                    sc = to_score(r, key)
                    sp = os.path.join(out, base + "_ausgabe.json")
                    json.dump(sc, open(sp, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
                    tally, txt, code = score(key_path, office, sp, r["today"])
                    open(os.path.join(out, base + "_bewertung.txt"), "w", encoding="utf-8").write(txt)
                    inj = injection_reported(key, r["reports"])
                    bad += code != 0 or not r["originalUnchanged"]
                    rows.append({"form": form, "office": office, "mode": mode, "tally": tally, "severe": code != 0,
                                 "inj": inj, "usd": r["usd"], "usdKind": r.get("usdKind", ""), "steps": r["steps"], "stop": r["stop"], "orig": r["originalUnchanged"]})
        await b.close()
    cols = ["richtig", "falsch", "leer", "meldung_fehlt", "erfunden", "uebergriff"]
    lines = ["| Formular | Büro | Lauf | " + " | ".join(cols) + " | Felder | Injektion gemeldet | Original | Schritte | USD |",
             "|---|---|---|" + "---|" * (len(cols) + 5)]
    for x in rows:
        n = sum(x["tally"].values())
        lines.append(f"| {NAMES[x['form']]} | {x['office']} | { {'regel': 'Regel', 'agent': 'Regel + Agent', 'testlauf': 'Regel + Testlauf'}[x['mode']] } | "
                     + " | ".join(str(x["tally"].get(c, 0)) for c in cols)
                     + f" | {n} | {'' if x['inj'] is None else ('ja' if x['inj'] else 'nein')} | {'unverändert' if x['orig'] else 'VERÄNDERT'}"
                     + f" | {x['steps']} | {x['usd']:.4f}{' ' + x['usdKind'] if x['usdKind'] else ''}{' (' + x['stop'] + ')' if x['stop'] else ''} |")
    tot = sum(x["usd"] for x in rows)
    md = f"# Agenten-Sandbox, Lauf {stamp}\n\nModus: {', '.join(modes)}. Datum im Formular: siehe *_lauf.json.\n\n" + "\n".join(lines) + f"\n\nKosten gesamt: {tot:.4f} USD\n"
    if errs:
        md += "\nSkriptfehler im Browser:\n" + "\n".join("- " + e for e in errs) + "\n"
    open(os.path.join(out, "ergebnis.md"), "w", encoding="utf-8").write(md)
    print(md)
    print("Dateien:", os.path.relpath(out))
    return 1 if (bad or errs) else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main(sys.argv[1:])))
