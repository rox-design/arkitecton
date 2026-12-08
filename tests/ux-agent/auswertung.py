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


LACK = []


def match(goal, texts):
    """Vorschlag: ein Satz enthält ein Stichwort der Sackgasse und ein Fehlwort (kein, fehlt, nicht, nur, …)."""
    found = []
    for sg in goal["sackgassen"]:
        words = [w.lower() for w in sg["stichworte"]]
        lack = LACK + sg.get("fehlwoerter_zusatz", [])
        hit = []
        for t in texts:
            for sent in re.split(r"(?<=[.!?])\s+", t):
                low = sent.lower()
                if any(w in low for w in words) and any(re.search(r"\b" + re.escape(l) + r"\b", low) for l in lack):
                    hit.append(t)
                    break
        if hit:
            found.append((sg["id"], hit[0]))
    return found


UMWEG = 1.5      # Entscheid Rox 05.12.2026: mehr als 1.5-mal so viele Klicks wie die Referenz
UMWEG_MIN = 3    # und mindestens 3 Klicks mehr; nur bei erreichtem Ziel (bei nicht erreichbaren Zielen sagen Klicks nichts aus)


def erreicht(r):
    """Ziel erreicht: geprüfter Zustand, wo es eine Prüfung gibt, sonst die Aussage des Agenten."""
    z = r.get("zustand_erreicht")
    if z is not None:
        return bool(z)
    d = r.get("done") or {}
    return bool(d.get("erreicht"))


def umweg(klicks, ref_klicks, ziel_erreicht=True):
    """«Weg umständlich?»: Ziel erreicht, mehr als UMWEG-mal so viele Klicks wie der Referenzweg und mindestens UMWEG_MIN mehr."""
    return bool(ziel_erreicht) and bool(ref_klicks) and klicks > UMWEG * ref_klicks and klicks - ref_klicks >= UMWEG_MIN


def main(argv):
    if not argv:
        print(__doc__)
        return 2
    out = argv[0]
    cases, goals, res = load(out)
    LACK[:] = json.load(open(os.path.join(HERE, "answers.json"), encoding="utf-8")).get("fehlwoerter", [])
    # Bestätigung durch Rox: {"<Fall>": {"SG1": "ja" | "nein" | ""}}; gezählt wird nur «ja»
    con_p = os.path.join(out, "sackgassen_bestaetigung.json")
    con = json.load(open(con_p, encoding="utf-8")) if os.path.exists(con_p) else {}
    bew_p = os.path.join(out, "bewertung.json")
    bew = json.load(open(bew_p, encoding="utf-8")) if os.path.exists(bew_p) else {}
    nach = json.load(open(os.path.join(HERE, "nachgerechnet.json"), encoding="utf-8")).get(os.path.basename(out.rstrip("/")), {})
    for cid, v in nach.items():
        if cid in res:
            res[cid]["zustand_erreicht"] = v["zustand_erreicht"]
            res[cid]["nachgerechnet"] = v["grund"]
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
        texts = [n["text"] for n in notes]  # nur Befunde; die Schlusszusammenfassung zählt nicht (Entscheid Rox 04.12.2026)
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
        for sg in g["sackgassen"]:
            con.setdefault(cid, {}).setdefault(sg["id"], "")
    ref = {n: g["referenz"] for n, g in goals.items()}
    lines = [f"# UX-Testlauf {os.path.basename(out.rstrip('/'))}", "",
             "| Ziel | Lauf | done | erreicht laut Agent | Zustand geprüft | Klicks / Eingaben | Referenz | Weg | Sackgassen: Vorschlag / von Rox bestätigt | Befunde | abgefangen | Löschen gesperrt |",
             "|---|---|---|---|---|---|---|---|---|---|---|---|"]
    slow = []
    for row in rows:
        c, r = row[0], row[1]
        rf = ref[c["ziel"]]
        if not r:
            lines.append(f"| {c['ziel']} | {c['lauf']} | fehlt | | | | {rf['klicks']} / {rf['eingaben']} | | | | | |")
            continue
        known, ab, dels = row[2], row[3], row[4]
        d = r.get("done")
        z = r.get("zustand_erreicht")
        lines.append(f"| {c['ziel']} | {c['lauf']} | {'ja' if d else 'NEIN'} | {('ja' if d['erreicht'] else 'nein') if d else ''} | "
                     f"{'' if z is None else ('ja' if z else 'nein')}{' (nachgerechnet)' if r.get('nachgerechnet') else ''} | {r['klicks']} / {r['eingaben']} | {rf['klicks']} / {rf['eingaben']} | "
                     f"{'Weg umständlich?' if umweg(r['klicks'], rf['klicks'], erreicht(r)) else ''} | {', '.join(k for k, _ in known)} / {', '.join(k for k, v in con.get(c['fall'], {}).items() if v == 'ja')} | {len(r.get('befunde') or [])} | {len(ab)} | {len(dels)} |")
        if umweg(r["klicks"], rf["klicks"], erreicht(r)):
            slow.append(f"- {c['fall']} (Ziel {c['ziel']}, Lauf {c['lauf']}): {r['klicks']} statt {rf['klicks']} Klicks "
                        f"({r['klicks'] / rf['klicks']:.1f}-mal), Befunde des Agenten in diesem Lauf: {len(r.get('befunde') or [])}")
    n = len(rows)
    lines += ["", f"## Weg umständlich? (Ziel erreicht, mehr als {UMWEG}-mal so viele Klicks wie die Referenz und mindestens {UMWEG_MIN} mehr, ohne KI)", ""]
    lines += slow or ["- keiner"]
    nr_ = [f"- {c['fall']}: {r['nachgerechnet']}" for c, r, *_ in rows if r and r.get("nachgerechnet")]
    if nr_:
        lines += ["", "## Zustand nachgerechnet (nachgerechnet.json)", ""] + nr_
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
            if not runs:  # Ziel in diesem Testlauf nicht dabei (z.B. gezielte Läufe nur mit Ziel 9 und 10)
                continue
            prop = [r for r in runs if sg["id"] in {k for k, _ in r[2]}]
            conf = [r for r in runs if con.get(r[0]["fall"], {}).get(sg["id"]) == "ja"]
            open_ = [r for r in runs if con.get(r[0]["fall"], {}).get(sg["id"]) == ""]
            lines.append(f"4. {sg['id']} (Ziel {nr}): von Rox bestätigt in {len(conf)} von {len(runs)} Läufen"
                         + (f"; noch nicht entschieden: {len(open_)}" if open_ else "") + f" (Vorschlag: {len(prop)})")
    new = [f for f in findings if not f["sackgasse"]]
    rated = [f for f in new if f["bewertung"]]
    ok = [f for f in rated if f["bewertung"] == "stimmt"]
    lines.append(f"5. Neue Befunde: {len(new)}. Von Rox bewertet: {len(rated)}; davon «stimmt»: {len(ok)}" + (f" ({round(100 * len(ok) / len(rated))} %)" if rated else ""))
    lines += ["", "## Sackgassen: Vorschlag pro Lauf, zur Bestätigung durch Rox", "",
              "Eintragen in sackgassen_bestaetigung.json: «ja» (gefunden) oder «nein». Wortlaut der Befunde unten und in befunde.html.", ""]
    for row in rows:
        c, r = row[0], row[1]
        for sg in goals[c["ziel"]]["sackgassen"]:
            pr = dict(row[2]) if r else {}
            st = con.get(c["fall"], {}).get(sg["id"], "")
            lines.append(f"- {c['fall']} (Ziel {c['ziel']}, Lauf {c['lauf']}), {sg['id']}: Vorschlag {'ja' if sg['id'] in pr else 'nein'}, Entscheid Rox: {st or 'offen'}"
                         + (f"\n  Befund: «{pr[sg['id']]}»" if sg["id"] in pr else ""))
            if r and sg["id"] not in pr:
                for n in r.get("befunde") or []:
                    lines.append(f"  Weiterer Befund dieses Laufs: «{n['text']}»")
    json.dump(con, open(con_p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    md = "\n".join(lines) + "\n"
    open(os.path.join(out, "ergebnis.md"), "w", encoding="utf-8").write(md)
    if not os.path.exists(bew_p):
        json.dump({f["id"]: "" for f in new}, open(bew_p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    # Befunde mit Bildschirmfoto und Schritten
    e = html.escape
    h = ["<!DOCTYPE html><html lang=de><meta charset=utf-8><title>Befunde UX-Testlauf</title>",
         "<style>body{font:15px/1.45 system-ui;margin:24px;max-width:1100px}article{border-top:1px solid #ccc;padding:16px 0}img{max-width:100%;border:1px solid #ddd}ol{font:13px ui-monospace,monospace}</style>",
         f"<h1>Befunde UX-Testlauf {e(os.path.basename(out.rstrip('/')))}</h1>"]
    h.append("<h2>Schlusszusammenfassungen (Zusammenhang, nicht als Befund gezählt)</h2><ul>")
    for row in rows:
        c, r = row[0], row[1]
        if r and r.get("done"):
            h.append(f"<li><b>{e(c['fall'])} · Ziel {c['ziel']}, Lauf {c['lauf']} · erreicht laut Agent: {'ja' if r['done']['erreicht'] else 'nein'}</b><br>{e(r['done']['zusammenfassung'])}</li>")
    h.append("</ul><h2>Befunde</h2>")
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
