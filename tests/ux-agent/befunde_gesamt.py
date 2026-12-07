#!/usr/bin/env python3
"""Eine Liste aller Befunde über mehrere Runden, ohne Doppelte, zur einmaligen Bewertung durch Rox.

Aufruf: python3 tests/ux-agent/befunde_gesamt.py <Ordner mit den Protokollordnern der Runden> [<Ausgabeordner>]
Liest befunde_gesamt.json (Zusammenfassung der Befunde mit Belegen) und die Protokolle der Runden.
Schreibt befunde_gesamt.html (jeder Befund mit «in wie vielen Runden» und einem Bildschirmfoto, eingebettet)
und bewertung_gesamt.json (leer, für Rox: «stimmt», «stimmt nicht» oder «unklar»; wird nie überschrieben).
Prüft, dass jeder Befund der Protokolle genau zugeordnet ist (keiner fehlt, keiner erfunden).
"""
import base64, html, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def lade(base, runden):
    notes = {}
    for nr, ordner in runden.items():
        d = os.path.join(base, ordner)
        faelle = json.load(open(os.path.join(d, "faelle.json"), encoding="utf-8"))
        for cid, c in faelle.items():
            p = os.path.join(d, cid + ".json")
            if not os.path.exists(p):
                continue
            r = json.load(open(p, encoding="utf-8"))
            for i, n in enumerate(r.get("befunde") or []):
                notes[f"{cid}-{i + 1}"] = {"runde": nr, "ziel": c["ziel"], "text": n["text"],
                                           "bild": os.path.join(d, cid, n["bild"]) if n.get("bild") else ""}
    return notes


def main(argv):
    if not argv:
        print(__doc__)
        return 2
    base, out = argv[0], (argv[1] if len(argv) > 1 else argv[0])
    k = json.load(open(os.path.join(HERE, "befunde_gesamt.json"), encoding="utf-8"))
    notes = lade(base, k["runden"])
    alle = k["befunde"] + k["geruest"]
    belegt = {b for x in alle for b in x["belege"]}
    fehlt = sorted(set(notes) - belegt)
    erfunden = sorted(belegt - set(notes))
    if fehlt or erfunden:
        print("Zuordnung unvollständig. Ohne Zuordnung:", fehlt, "Beleg ohne Protokoll:", erfunden)
        return 1
    e = html.escape
    h = ["<!DOCTYPE html><html lang=de><meta charset=utf-8><title>Befunde UX-Testlauf, Runden 1 bis 3 und gezielte Läufe G</title>",
         "<style>body{font:15px/1.45 system-ui;margin:24px;max-width:1100px}article{border-top:1px solid #ccc;padding:16px 0}"
         "img{max-width:100%;border:1px solid #ddd}.m{color:#666;font-size:13px}details{margin-top:6px}</style>",
         f"<h1>Befunde UX-Testlauf, Runden 1 bis 3 und gezielte Läufe G</h1><p>{len(k['befunde'])} Befunde ohne Doppelte aus {len(notes)} Notizen des Agenten. "
         "Bewertung einmal pro Befund in <code>bewertung_gesamt.json</code>: «stimmt», «stimmt nicht» oder «unklar».</p>"]

    def lab(r):
        return "gezielte Läufe" if r == "G" else f"Runde {r}"

    def block(x, bewerten):
        runden = sorted({notes[b]["runde"] for b in x["belege"]})
        if not x["belege"]:
            h.append(f"<article><h2>{e(x['id'])} · Gerüst</h2><p>{e(x['text'])}</p></article>")
            return 0
        bild = next((notes[b]["bild"] for b in x["belege"] if notes[b]["bild"] and os.path.exists(notes[b]["bild"])), "")
        img = ""
        if bild:
            img = '<img alt="Bildschirmfoto" src="data:image/png;base64,' + base64.b64encode(open(bild, "rb").read()).decode() + '">'
        quelle = next((b for b in x["belege"] if notes[b]["bild"]), x["belege"][0])
        h.append(f"<article><h2>{e(x['id'])} · {e(x.get('bereich', 'Gerüst'))}" + (f" · bekannte Sackgasse {e(x['sackgasse'])}" if x.get("sackgasse") else "") + "</h2>"
                 f"<p>{e(x['text'])}</p><p class=m>In {len(runden)} von {len(k['runden'])} Testläufen ({', '.join(lab(r) for r in runden)}). "
                 f"Belege: {e(', '.join(x['belege']))}. Bildschirmfoto: {e(quelle)}, {lab(notes[quelle]['runde'])}."
                 + (f" Stand: {e(x['stand'])}." if x.get("stand") else "") + "</p>"
                 + "<details><summary>Wortlaut des Agenten</summary><ul>"
                 + "".join(f"<li>{e(b)} ({lab(notes[b]['runde'])}, Ziel {notes[b]['ziel']}): {e(notes[b]['text'])}</li>" for b in x["belege"])
                 + f"</ul></details>{img}</article>")
        return len(runden)

    zahl = {x["id"]: block(x, True) for x in k["befunde"]}
    h.append("<h1>Fehlbefunde des Testgerüsts (nicht zur Bewertung)</h1>")
    for x in k["geruest"]:
        block(x, False)
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, "befunde_gesamt.html"), "w", encoding="utf-8").write("\n".join(h))
    bp = os.path.join(out, "bewertung_gesamt.json")
    if not os.path.exists(bp):
        json.dump({x["id"]: "" for x in k["befunde"]}, open(bp, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    for x in k["befunde"]:
        print(f"{x['id']} ({zahl[x['id']]} von {len(k['runden'])}): {x['text']}")
    print("Geschrieben:", os.path.join(out, "befunde_gesamt.html"), "und", bp)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
