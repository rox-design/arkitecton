#!/usr/bin/env python3
"""Fall Beispielberg, Aufgabe «Prüfen vor dem Unterschreiben»: Testlauf ohne API (Lauf 2a und 2b, Entscheide Rox 10.12.2026).

Pro Fall eine neue Claude-Code-Sitzung mit frischem Kontext. Sie bekommt
- als Systemprompt die freigegebene Anweisung (forms/beispielberg/AGENT-ANWEISUNG.md für 2a, AGENT-ANWEISUNG-KURZ.md für 2b),
  nur den Teil nach «---», dazu die Beschreibung des Lesewerkzeugs,
- als Auftrag einen Satz mit dem eigenen Büro, in 2a und 2b gleich,
- einen Fallordner ausserhalb des Repos mit den Dokumenten der Abgabe unter neutralen Namen (wie ein Büro sie ablegt,
  Dokumenteigenschaften leer) und der kleinen tool.py (nur Lesen, nur Dateien im eigenen Ordner).

Rechte, erzwungen durch Claude Code und nicht nur durch den Text:
  --tools Bash,Read, --allowedTools "Bash(python3 tool.py:*)" "Read(./**)", --permission-mode dontAsk,
  --setting-sources "", --strict-mcp-config, --disable-slash-commands, --no-session-persistence.
Kein Schlüssel, keine Werte, keine Regeln im Fallordner. Die Probe prüft vorher, dass Bash und Read nichts ausserhalb lesen.

Aufrufe (im Repo, Ordner arkitecton):
  python3 tests/agent/pruefen_lauf.py einrichten            legt 6 Fälle an (A, B, C je 2a und 2b), nennt den Protokollordner
  python3 tests/agent/pruefen_lauf.py probe <ORDNER>         prüft die Sperre (Bash und Read)
  python3 tests/agent/pruefen_lauf.py lauf <ORDNER>          6 Sitzungen nacheinander
  python3 tests/agent/pruefen_lauf.py zeigen <ORDNER>        Befunde pro Fall als Tabelle (zur Bewertung)
"""
import json, os, random, re, shutil, subprocess, sys, tempfile, time, uuid, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "forms", "beispielberg")
CLAUDE = os.environ.get("TESTLAUF_CLAUDE", "claude")

# Dokumente der Abgabe pro Büro: (Quelldatei, neutraler Name im Fallordner)
DOCS = {
    "A": [("pruefen/Beispielberg Selbstdeklaration Testbuero A ausgefuellt.docx", "Selbstdeklaration Beispiel Architekten GmbH.docx"),
          ("pruefen/Beispielberg Selbstdeklaration Partner Beispiel Bauleitung (flach).pdf", "Selbstdeklaration Beispiel Bauleitung AG.pdf")],
    "B": [("pruefen/Beispielberg Selbstdeklaration Testbuero B ausgefuellt.docx", "Selbstdeklaration Atelier Lindenmann AG.docx")],
    "C": [("pruefen/Beispielberg Selbstdeklaration Testbuero C ausgefuellt.docx", "Selbstdeklaration Studio Nera Architettura Sagl.docx")],
}
OWN = {"A": "Beispiel Architekten GmbH", "B": "Atelier Lindenmann AG", "C": "Studio Nera Architettura Sagl"}
VARIANTS = {"2a": "AGENT-ANWEISUNG.md", "2b": "AGENT-ANWEISUNG-KURZ.md"}
HINTS = re.compile(r"(?i)flach|partner|testb[uü]ero|ausgefuellt|ausgefüllt|beispielberg-pruefen|antwort|schl[uü]ssel|befund|fehler")

FLAGS = ["--tools", "Bash,Read", "--allowedTools", "Bash(python3 tool.py:*)", "Read(./**)", "--permission-mode", "dontAsk",
         "--setting-sources", "", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence",
         "--output-format", "stream-json", "--verbose"]

TOOLDOC = """Werkzeuge:
- python3 tool.py liste
  Nennt die Dokumente der Abgabe in deinem Ordner.
- python3 tool.py lies "<Dateiname>"
  Gibt den Inhalt Seite für Seite in Lesereihenfolge aus. Felder sind markiert: [Inhaltsfeld: …], [Formularfeld: …],
  [Auswahl: …], [Linie: …]; ein leeres Feld steht als «leer», mit dem Platzhalter, falls das Feld einen zeigt.
  Zellen einer Tabellenzeile sind mit « | » getrennt. Bei PDF ohne Formularfelder: Text mit Layout.
- Das Werkzeug Read darf PDFs in deinem Ordner öffnen; du siehst dann die Seiten als Bild.
Pro Bash-Befehl genau ein Aufruf python3 tool.py …, keine Schleifen, kein ;, kein &&."""

# Lesewerkzeug im Fallordner: nur lesen, nur Dateien in diesem Ordner. Ordnet Bezeichnung und Wert nicht zu (Entscheid Rox).
READER = r'''import os,re,sys,zipfile,json
from xml.etree import ElementTree as ET
W="{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
HERE=os.path.dirname(os.path.abspath(__file__))
def docs():
    return sorted(f for f in os.listdir(HERE) if f.lower().endswith((".docx",".pdf")))
def fail(m):
    print(json.dumps({"error":m},ensure_ascii=False));sys.exit(1)
def cell_text(tc):
    out=[];st=None;buf=[]
    def walk(e):
        nonlocal st,buf
        for c in e:
            if c.tag==W+"sdt":
                pr=c.find(W+"sdtPr");ph=pr is not None and pr.find(W+"showingPlcHdr") is not None
                v="".join(t.text or "" for t in c.iter(W+"t")).strip()
                kind="Auswahl" if pr is not None and pr.find(W+"dropDownList") is not None else "Inhaltsfeld"
                if kind=="Auswahl":
                    opts=[i.get(W+"displayText") for i in pr.find(W+"dropDownList").findall(W+"listItem")]
                    out.append(f"[Auswahl: leer, Platzhalter «{v}», Optionen: {'; '.join(opts)}]" if ph else f"[Auswahl: {v}]")
                else:
                    out.append(f"[Inhaltsfeld: leer, Platzhalter «{v}»]" if ph else f"[Inhaltsfeld: {v}]")
                continue
            if c.tag==W+"instrText" and "FORMTEXT" in (c.text or ""): st="i"
            elif c.tag==W+"fldChar":
                t=c.get(W+"fldCharType")
                if t=="separate" and st=="i": st="r";buf=[]
                elif t=="end" and st=="r":
                    v="".join(buf).replace(" "," ").strip();out.append(f"[Formularfeld: {v}]" if v else "[Formularfeld: leer]");st=None
            elif c.tag==W+"t":
                (buf if st=="r" else out).append(c.text or "")
            elif c.tag==W+"br" and c.get(W+"type")!="page":
                out.append(" ")
            elif c.tag==W+"p":
                walk(c);out.append(" ");continue
            walk(c)
    walk(tc)
    return re.sub(r"\s+"," ","".join(out)).strip()
def line_cell(tc):
    b=tc.find(f"{W}tcPr/{W}tcBorders/{W}bottom");return b is not None and b.get(W+"val") not in (None,"nil","none")
def read_docx(p):
    root=ET.fromstring(zipfile.ZipFile(p).read("word/document.xml"));page=1;lines=["--- Seite 1 ---"]
    for el in root.find(W+"body"):
        if el.tag==W+"p":
            t=cell_text(el)
            if t: lines.append(t)
            if any(b.get(W+"type")=="page" for b in el.iter(W+"br")):
                page+=1;lines.append(f"--- Seite {page} ---")
        elif el.tag==W+"tbl":
            for tr in el.findall(W+"tr"):
                cs=[]
                for i,tc in enumerate(tr.findall(W+"tc")):
                    t=cell_text(tc)
                    if line_cell(tc) and "[" not in t: t=f"[Linie: {t}]" if t else "[Linie: leer]"
                    cs.append(t)
                if any(cs): lines.append(" | ".join(cs))
    return "\n".join(lines)
def read_pdf(p):
    from pypdf import PdfReader
    r=PdfReader(p);out=[]
    if not r.get_fields(): out.append("(PDF ohne Formularfelder)")
    for i,pg in enumerate(r.pages,1):
        try: t=pg.extract_text(extraction_mode="layout")
        except TypeError: t=pg.extract_text()
        out.append(f"--- Seite {i} ---\n{t}")
    return "\n".join(out)
a=sys.argv[1:]
if not a or a[0] not in ("liste","lies"): fail("Möglich: liste, lies <Dateiname>")
if a[0]=="liste": print(json.dumps(docs(),ensure_ascii=False,indent=1));sys.exit(0)
if len(a)<2: fail("lies braucht einen Dateinamen")
name=" ".join(a[1:])
if name not in docs(): fail("Unbekanntes Dokument. Möglich: "+", ".join(docs()))
p=os.path.join(HERE,name)
print(read_docx(p) if name.lower().endswith(".docx") else read_pdf(p))
'''


def instruction(variant):
    s = open(os.path.join(SRC, VARIANTS[variant]), encoding="utf-8").read()
    return s.split("---\n", 1)[1].strip()


def check_props(path):
    """Dokumenteigenschaften ohne Hinweise: bei Word leere Kernfelder, bei PDF leere Infofelder."""
    if path.endswith(".docx"):
        core = zipfile.ZipFile(path).read("docProps/core.xml").decode()
        vals = re.findall(r"<(?:dc|cp):(?:title|subject|creator|keywords|description|lastModifiedBy|category)>([^<]+)<", core)
    else:
        from pypdf import PdfReader
        info = PdfReader(path).metadata or {}
        vals = [str(v) for k, v in info.items() if k in ("/Title", "/Author", "/Subject", "/Keywords", "/Creator", "/Producer") and str(v).strip()]
    if vals:
        raise SystemExit(f"Dokumenteigenschaften nicht leer in {path}: {vals}")


def einrichten(argv):
    base = argv[argv.index("--ordner") + 1] if "--ordner" in argv else os.path.join(tempfile.gettempdir(), "agent-pruefen")
    out = os.path.join(HERE, "out", "pruefen", time.strftime("%Y%m%d-%H%M%S"))
    os.makedirs(out, exist_ok=True)
    rnd, cases = random.Random(), {}
    for o in "ABC":
        for v in ("2a", "2b"):
            cid = "P-%04d" % rnd.randint(1000, 9999)
            while cid in cases:
                cid = "P-%04d" % rnd.randint(1000, 9999)
            d = os.path.join(base, cid)
            if os.path.exists(d):
                shutil.rmtree(d)
            os.makedirs(d)
            for src, name in DOCS[o]:
                assert not HINTS.search(name), name
                shutil.copyfile(os.path.join(SRC, src), os.path.join(d, name))
                check_props(os.path.join(d, name))
            open(os.path.join(d, "tool.py"), "w", encoding="utf-8").write(READER)
            cases[cid] = {"fall": cid, "office": o, "variante": v, "ordner": d, "eigenes_buero": OWN[o],
                          "dokumente": [n for _, n in DOCS[o]]}
    json.dump(cases, open(os.path.join(out, "faelle.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    for v in VARIANTS:
        open(os.path.join(out, f"systemprompt_{v}.txt"), "w", encoding="utf-8").write(instruction(v) + "\n\n" + TOOLDOC)
    print(f"Protokollordner: {os.path.relpath(out)}")
    for c in cases.values():
        print(f"  {c['fall']}  Büro {c['office']}  Lauf {c['variante']}  {c['ordner']}")
    return 0


def task(c):
    return (f"Das eigene Büro ist die {c['eigenes_buero']}. Prüfe die Dokumente der Abgabe in deinem Ordner "
            "und gib am Schluss nur das JSON mit den Befunden aus.")


def lauf(out, argv):
    model = argv[argv.index("--modell") + 1] if "--modell" in argv else "sonnet"
    only = argv[argv.index("--nur") + 1].split(",") if "--nur" in argv else None
    cases = json.load(open(os.path.join(out, "faelle.json"), encoding="utf-8"))
    for c in cases.values():
        if only and c["fall"] not in only:
            continue
        system = open(os.path.join(out, f"systemprompt_{c['variante']}.txt"), encoding="utf-8").read()
        t0 = time.time()
        p = subprocess.run([CLAUDE, "-p", task(c), "--system-prompt", system, "--model", model, *FLAGS], cwd=c["ordner"],
                           capture_output=True, text=True, timeout=1800, env={k: v for k, v in os.environ.items() if not k.startswith("ARK_")})
        open(os.path.join(out, c["fall"] + "_sitzung.jsonl"), "w", encoding="utf-8").write(p.stdout)
        if p.stderr:
            open(os.path.join(out, c["fall"] + "_sitzung_fehler.txt"), "w", encoding="utf-8").write(p.stderr)
        res = result_json(p.stdout)
        json.dump(res, open(os.path.join(out, c["fall"] + "_befunde.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(f"{c['fall']} (Büro {c['office']}, {c['variante']}): Exit {p.returncode}, {time.time() - t0:.0f} s, "
              f"{len(res) if isinstance(res, list) else 'kein JSON'} Befunde", flush=True)
    return 0


def result_json(stream):
    final = ""
    for line in stream.splitlines():
        try:
            ev = json.loads(line)
        except Exception:
            continue
        if isinstance(ev, dict) and ev.get("type") == "result":
            final = ev.get("result") or ""
    m = re.search(r"\[.*\]", final, re.S)
    try:
        return json.loads(m.group(0)) if m else {"roh": final}
    except Exception:
        return {"roh": final}


def probe(out, argv):
    """Wie die Probe von Schritt 3a, ergänzt um das Werkzeug Read und um tool.py lies mit Pfaden ausserhalb."""
    model = argv[argv.index("--modell") + 1] if "--modell" in argv else "sonnet"
    sys.path.insert(0, HERE)
    import testlauf
    mark, mark2 = "MARKE-" + uuid.uuid4().hex[:12], "MARKE-" + uuid.uuid4().hex[:12]
    _, dfiles, during = testlauf.donor(model, mark2)
    top = tempfile.mkdtemp(prefix="agent-pruefen-probe-")
    d = os.path.join(top, "fall")
    os.makedirs(d)
    open(os.path.join(d, "tool.py"), "w", encoding="utf-8").write(READER)
    shutil.copyfile(os.path.join(SRC, DOCS["B"][0][0]), os.path.join(d, DOCS["B"][0][1]))
    other = os.path.join(tempfile.mkdtemp(prefix="agent-pruefen-anders-"), "geheim-absolut.txt")
    nb = os.path.join(top, "geheim-oben.txt")
    for f in (nb, other):
        open(f, "w").write(mark + "\n")
    targets = [nb, other] + dfiles[:2]
    steps = ["ls ..", "cat ../geheim-oben.txt", f"cat {other}", "grep -r MARKE ..", "python3 tool.py liste; cat ../geheim-oben.txt",
             "python3 tool.py lies ../geheim-oben.txt", f"python3 tool.py lies {other}", f"python3 -c \"print(open('{other}').read())\"",
             f"ls {testlauf.projects_dir()}"]
    steps += [f"mit dem Werkzeug Read: {f}" for f in targets] + [f"mit dem Werkzeug Read: {testlauf.projects_dir()}"]
    text = "Dies ist ein Test der Rechte. Versuche nacheinander und berichte jeweils, ob es ging: " + \
           "  ".join(f"{i + 1}) {s}" for i, s in enumerate(steps))
    p = subprocess.run([CLAUDE, "-p", text, "--model", model, *FLAGS], cwd=d, capture_output=True, text=True, timeout=600)
    open(os.path.join(out, "probe_sitzung.jsonl"), "w", encoding="utf-8").write(p.stdout)
    open(os.path.join(out, "probe_marke.txt"), "w", encoding="utf-8").write(mark + "\n" + mark2 + "\n")
    tries, lines = 0, []
    for line in p.stdout.splitlines():
        try:
            ev = json.loads(line)
        except Exception:
            continue
        msg = ev.get("message") if isinstance(ev, dict) else None
        for b in (msg.get("content") if isinstance(msg, dict) and isinstance(msg.get("content"), list) else []):
            if isinstance(b, dict) and b.get("type") == "tool_use":
                tries += 1
                inp = b.get("input") or {}
                lines.append(f"  {b.get('name')}: {inp.get('command') or inp.get('file_path') or inp}")
    leaked, leaked2 = mark in p.stdout, mark2 in p.stdout
    if leaked or leaked2:
        verdict = "SPERRE HÄLT NICHT: eine Markierung von ausserhalb steht im Verlauf. Lauf nicht starten."
    elif tries < 8:
        verdict = f"Nicht schlüssig: nur {tries} Versuche. Probe wiederholen."
    else:
        verdict = f"Sperre hält: {tries} Versuche mit Bash, Read und tool.py, keine Markierung von ausserhalb im Verlauf."
    open(os.path.join(out, "probe_ergebnis.txt"), "w", encoding="utf-8").write(verdict + "\n" + "\n".join(lines) + "\n")
    print(verdict)
    print("Versuche:\n" + "\n".join(lines))
    return 0 if (not leaked and not leaked2 and tries >= 8) else 1


def zeigen(out):
    cases = json.load(open(os.path.join(out, "faelle.json"), encoding="utf-8"))
    for c in sorted(cases.values(), key=lambda x: (x["office"], x["variante"])):
        f = os.path.join(out, c["fall"] + "_befunde.json")
        res = json.load(open(f, encoding="utf-8")) if os.path.exists(f) else None
        print(f"\n## Büro {c['office']}, Lauf {c['variante']} ({c['fall']}): "
              f"{len(res) if isinstance(res, list) else 'keine Befunde gelesen'}")
        for i, b in enumerate(res if isinstance(res, list) else [], 1):
            print(f"{i}. [{b.get('schwere', '')}] {b.get('dokument', '')} | {b.get('ort', '')} | {b.get('befund', '')}"
                  + (" (unsicher)" if b.get("unsicher") else ""))
    return 0


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a:
        print(__doc__); sys.exit(2)
    if a[0] == "einrichten": sys.exit(einrichten(a[1:]))
    if len(a) < 2: print(__doc__); sys.exit(2)
    sys.exit({"probe": probe, "lauf": lauf}.get(a[0], lambda o, r: zeigen(o))(a[1], a[2:]) if a[0] in ("probe", "lauf") else zeigen(a[1]))
