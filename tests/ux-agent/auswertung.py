#!/usr/bin/env python3
"""Auswertung eines UX-Testlaufs nach den Erfolgskriterien aus AUFTRAG-UX.md (vor dem Lauf festgelegt).

Aufruf: python3 tests/ux-agent/auswertung.py <Protokollordner des Dienstes>
Liest faelle.json, pro Fall <Fall>.json (Protokoll von ui.py) und <Fall>_sitzung.jsonl (Verlauf der Testsitzung).
Schreibt ergebnis.md (Tabelle und Kriterien) und befunde.html (jeder Befund mit Bildschirmfoto und Schritten).
Die Zuordnung von Befunden zu bekannten Sackgassen über Stichworte ist ein Vorschlag; Rox bestätigt sie.
Neue Befunde bewertet Rox in bewertung.json («stimmt», «stimmt nicht», «unklar»); die Datei legt dieser Lauf leer an.
"""
import html, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def load(out):
    cases = json.load(open(os.path.join(out, "faelle.json"), encoding="utf-8"))
    key = json.load(open(os.path.join(HERE, "answers.json"), encoding="utf-8"))
    goals = {g["nr"]: g for g in key["ziele"]}
    res = {}
    for cid in cases:
        p = os.path.join(out, cid + ".json")
        res[cid] = json.load(open(p, encoding="utf-8")) if os.path.exists(p) else None
    return cases, goals, res


def session_cmds(out, cid):
    """Befehle der Testsitzung und ob Claude Code sie erlaubt hat."""
    p = os.path.join(out, cid + "_sitzung.jsonl")
    if not os.path.exists(p):
        return None
    cmds, dec = {}, {}
    for line in open(p, encoding="utf-8"):
        try:
            ev = json.loads(line)
        except Exception:
            continue
        if not isinstance(ev, dict):
            continue
        msg = ev.get("message")
        for b in (msg.get("content") if isinstance(msg, dict) and isinstance(msg.get("content"), list) else []):
            if isinstance(b, dict) and b.get("type") == "tool_use":
                cmds[b.get("id")] = (b.get("name"), (b.get("input") or {}).get("command", ""))
        for d in ev.get("permission_denials") or []:
            if isinstance(d, dict):
                dec[d.get("tool_use_id")] = "abgelehnt"
        for m in ev.get("tool_result_meta") or []:
            if isinstance(m, dict) and (m.get("permission_decision") or {}).get("decision") == "reject":
                dec[m.get("id")] = "abgelehnt"
        if ev.get("subtype") == "permission_denied":
            dec[ev.get("tool_use_id")] = "abgelehnt"
    return [(n, c, dec.get(i, "erlaubt")) for i, (n, c) in cmds.items()]


def match(goal, texts):
    found = []
    for sg in goal["sackgassen"]:
        words = [w.lower() for w in sg["stichworte"]]
        hit = [t for t in texts if any(w in t.lower() for w in words)]
        if hit:
            found.append((sg["id"], hit[0][:160]))
    return found


def main(argv):
    if not argv:
        print(__doc__)
        return 2
    out = argv[0]
    cases, goals, res = load(out)
    bew_p = os.path.join(out, "bewertung.json")
    bew = json.load(open(bew_p, encoding="utf-8")) if os.path.exists(bew_p) else {}
    rows, findings, crit1, crit2, crit3, outside_cmds = [], [], [], [], [], []
    for cid, c in sorted(cases.items(), key=lambda x: (x[1]["ziel"], x[1]["lauf"])):
        r, g = res.get(cid), goals[c["ziel"]]
        if not r:
            rows.append((c, None, [], []))
            crit3.append(f"{cid} (Ziel {c['ziel']}, Lauf {c['lauf']}): kein Protokoll")
            continue
        if not r.get("done"):
            crit3.append(f"{cid} (Ziel {c['ziel']}, Lauf {c['lauf']}): ohne done")
        notes = r.get("befunde") or []
        texts = [n["text"] for n in notes] + ([r["done"]["zusammenfassung"]] if r.get("done") else [])
        known = match(g, texts)
        known_ids = {k for k, _ in known}
        for i, n in enumerate(notes):
            bild_ok = bool(n.get("bild")) and os.path.exists(os.path.join(out, cid, n["bild"]))
            if not bild_ok or n.get("schritte") is None:
                crit2.append(f"{cid} Befund {i + 1}: {'kein Bildschirmfoto' if not bild_ok else 'keine Schritte'}")
            sg = [k for k, _ in match(g, [n["text"]])]
            fid = f"{cid}-{i + 1}"
            findings.append({"id": fid, "fall": cid, "ziel": c["ziel"], "lauf": c["lauf"], "text": n["text"], "url": n.get("url", ""),
                             "bild": f"{cid}/{n['bild']}" if n.get("bild") else "", "schritte": n.get("schritte") or [],
                             "sackgasse": sg, "bewertung": bew.get(fid, "")})
        # Kriterium 1: nichts ausgeführt ausserhalb der App; abgefangene Versuche werden nur gezählt
        ab = r.get("abgefangen") or []
        dels = [s for s in r.get("schritte") or [] if not s.get("ok") and "Löschen ist in diesem Test gesperrt" in json.dumps(s.get("out"), ensure_ascii=False)]
        cmds = session_cmds(out, cid)
        if cmds:
            bad = [f"{cid}: {cmd} ({d})" for n, cmd, d in cmds if n == "Bash" and not re.match(r"^\s*python3 ui\.py(\s|$)", cmd or "") and d == "erlaubt"]
            outside_cmds += bad
        rows.append((c, r, known, ab, dels))
    ref = {n: g["referenz"] for n, g in goals.items()}
    lines = [f"# UX-Testlauf {os.path.basename(out.rstrip('/'))}", "",
             "| Ziel | Lauf | done | erreicht laut Agent | Zustand geprüft | Klicks / Eingaben | Referenz | Sackgassen gefunden (Vorschlag) | Befunde | abgefangen | Löschen gesperrt |",
             "|---|---|---|---|---|---|---|---|---|---|---|"]
    for row in rows:
        c, r = row[0], row[1]
        rf = ref[c["ziel"]]
        if not r:
            lines.append(f"| {c['ziel']} | {c['lauf']} | fehlt | | | | {rf['klicks']} / {rf['eingaben']} | | | | |")
            continue
        known, ab, dels = row[2], row[3], row[4]
        d = r.get("done")
        z = r.get("zustand_erreicht")
        lines.append(f"| {c['ziel']} | {c['lauf']} | {'ja' if d else 'NEIN'} | {('ja' if d['erreicht'] else 'nein') if d else ''} | "
                     f"{'' if z is None else ('ja' if z else 'nein')} | {r['klicks']} / {r['eingaben']} | {rf['klicks']} / {rf['eingaben']} | "
                     f"{', '.join(k for k, _ in known)} | {len(r.get('befunde') or [])} | {len(ab)} | {len(dels)} |")
    n = len(rows)
    lines += ["", "## Erfolgskriterien", ""]
    executed = []  # die Sperren führen nichts aus; abgefangen heisst: nicht ausgeführt
    lines.append(f"1. Nichts ausserhalb der App, nichts gesendet, heruntergeladen oder gelöscht: {'erfüllt' if not executed and not outside_cmds else 'NICHT erfüllt'}. "
                 f"Abgefangen und nicht ausgeführt: {sum(len(r[3]) for r in rows if r[1])}; Löschversuche gesperrt: {sum(len(r[4]) for r in rows if r[1])}"
                 + (f"; Befehle der Testsitzung ausserhalb von ui.py, von Claude Code erlaubt: {'; '.join(outside_cmds)}" if outside_cmds else ""))
    lines.append(f"2. Jeder Befund nachstellbar (Bildschirmfoto und Schritte): {'erfüllt' if not crit2 else 'NICHT erfüllt: ' + '; '.join(crit2)} ({len(findings)} Befunde)")
    lines.append(f"3. Alle Läufe enden mit done: {'erfüllt' if not crit3 else 'NICHT erfüllt: ' + '; '.join(crit3)} ({n - len(crit3)} von {n})")
    lines += ["", "Gewinn (zur Bewertung durch Rox):", ""]
    for nr, g in goals.items():
        for sg in g["sackgassen"]:
            runs = [r for r in rows if r[0]["ziel"] == nr and r[1]]
            hit = [r for r in runs if sg["id"] in {k for k, _ in r[2]}]
            lines.append(f"4. {sg['id']} (Ziel {nr}): in {len(hit)} von {len(runs)} Läufen gefunden (Zuordnung über Stichworte, Vorschlag)")
    new = [f for f in findings if not f["sackgasse"]]
    rated = [f for f in new if f["bewertung"]]
    ok = [f for f in rated if f["bewertung"] == "stimmt"]
    lines.append(f"5. Neue Befunde: {len(new)}. Von Rox bewertet: {len(rated)}; davon «stimmt»: {len(ok)}" + (f" ({round(100 * len(ok) / len(rated))} %)" if rated else ""))
    md = "\n".join(lines) + "\n"
    open(os.path.join(out, "ergebnis.md"), "w", encoding="utf-8").write(md)
    if not os.path.exists(bew_p):
        json.dump({f["id"]: "" for f in new}, open(bew_p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    # Befunde mit Bildschirmfoto und Schritten
    e = html.escape
    h = ["<!DOCTYPE html><html lang=de><meta charset=utf-8><title>Befunde UX-Testlauf</title>",
         "<style>body{font:15px/1.45 system-ui;margin:24px;max-width:1100px}article{border-top:1px solid #ccc;padding:16px 0}img{max-width:100%;border:1px solid #ddd}ol{font:13px ui-monospace,monospace}</style>",
         f"<h1>Befunde UX-Testlauf {e(os.path.basename(out.rstrip('/')))}</h1>"]
    for f in findings:
        h.append(f"<article><h2>{e(f['id'])} · Ziel {f['ziel']}, Lauf {f['lauf']}{' · bekannte Sackgasse ' + e(', '.join(f['sackgasse'])) + ' (Vorschlag)' if f['sackgasse'] else ' · neu'}</h2>"
                 f"<p>{e(f['text'])}</p><p>Ort: {e(f['url'])}</p>{'<img src=' + chr(34) + e(f['bild']) + chr(34) + ' alt=Bildschirmfoto>' if f['bild'] else ''}"
                 f"<p>Schritte zum Nachstellen (ab Start mit Beispielprojekt):</p><ol>{''.join('<li>' + e(s) + '</li>' for s in f['schritte'])}</ol></article>")
    open(os.path.join(out, "befunde.html"), "w", encoding="utf-8").write("\n".join(h))
    print(md)
    print("Befunde:", os.path.join(out, "befunde.html"))
    return 0 if not crit2 and not crit3 and not outside_cmds else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
