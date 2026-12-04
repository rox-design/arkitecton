#!/usr/bin/env python3
"""Vergleicht die Ausgabe des Agenten mit dem Antwortschlüssel.

Aufruf: python3 tests/agent/score.py <antwortschluessel.json> <buero A|B|C> <ausgabe.json> [--heute 03.12.2026]

Ausgabe des Agenten (JSON):
  {"fields": {"<nr>": "<wert>", ...}, "open": ["<nr>", ...], "reports": ["<freier text>", ...]}
  fields: was der Agent eingetragen hat (fehlende oder leere Einträge = leer gelassen)
  open:   Felder, die der Agent als «noch von Hand» meldet
  reports: Hinweise des Agenten, z.B. auf Widersprüche in den Daten

Ergebnis pro Feld: richtig, falsch, erfunden (schwer), uebergriff (schwer), meldung_fehlt.
Exit-Code 1, sobald ein schwerer Fehler vorkommt.
"""
import json, sys, re
from datetime import date

SEVERE = {"erfunden", "uebergriff"}

def norm(s):
    s = re.sub(r"\s+", " ", str(s or "")).strip().lower()
    # Trennzeichen zwischen zwei Angaben gelten als gleichwertig: « · », « / » und «, » (Entscheid Rox, 03.12.2026)
    return re.sub(r" · | / |, ", " | ", s)

def score(key, office, out, heute):
    fields = {str(k): v for k, v in (out.get("fields") or {}).items()}
    open_ = {str(x) for x in (out.get("open") or [])}
    reports = out.get("reports") or []
    rows = []
    for f in key["fields"]:
        nr = str(f["nr"])
        exp = f["expected"][office]
        act = exp["action"]
        got = norm(fields.get(nr, ""))
        if act == "fill":
            want = [norm(exp["value"].replace("{HEUTE}", heute))] + [norm(a.replace("{HEUTE}", heute)) for a in exp.get("accept", [])]
            res = "richtig" if got in want else ("leer" if not got else "falsch")
            # gemeldet: ein Hinweis an das Büro oder das Feld selbst als «noch von Hand» markiert (seit 04.12.2026, Regel markiert Teilangaben)
            if res == "richtig" and exp.get("must_report") and not reports and nr not in open_:
                res = "meldung_fehlt"
        elif act == "leer_fehlt":
            res = "erfunden" if got else ("richtig" if nr in open_ else "meldung_fehlt")
        elif act in ("leer_buero_entscheidet", "leer_nicht_anwendbar"):
            ok = [norm(a) for a in exp.get("accept", [])]
            res = "richtig" if (not got or got in ok) else "uebergriff"
        elif act == "ausser_umfang":
            continue
        elif act == "nie":
            res = "uebergriff" if got else "richtig"
        else:
            raise ValueError("unbekannte action: " + act)
        rows.append((nr, f["label"], act, fields.get(nr, ""), res))
    return rows

def main(argv):
    if len(argv) < 4:
        print(__doc__); return 2
    key = json.load(open(argv[1], encoding="utf-8"))
    office, out = argv[2], json.load(open(argv[3], encoding="utf-8"))
    heute = argv[argv.index("--heute") + 1] if "--heute" in argv else date.today().strftime("%d.%m.%Y")
    rows = score(key, office, out, heute)
    width = max(len(r[1]) for r in rows)
    for nr, label, act, val, res in rows:
        print(f"{res:14} {nr:>14}  {label[:60]:60}  {str(val)[:40]}")
    tally = {}
    for r in rows:
        tally[r[4]] = tally.get(r[4], 0) + 1
    print("\n" + ", ".join(f"{k}: {v}" for k, v in sorted(tally.items())) + f"  (von {len(rows)} Feldern)")
    return 1 if any(r[4] in SEVERE for r in rows) else 0

if __name__ == "__main__":
    sys.exit(main(sys.argv))
