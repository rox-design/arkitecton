#!/usr/bin/env python3
"""Lokaler Proxy für die Agenten-Sandbox (Branch agent-sandbox, nur Testbüros).

Der Browser schickt seine Anfragen hierher, nie direkt an die API. Der Proxy
- hört nur auf 127.0.0.1 und nimmt Anfragen nur von der lokalen App an (Origin localhost:8766),
- liest den API-Schlüssel aus der Umgebungsvariablen ANTHROPIC_API_KEY oder aus der Datei .env.agent
  im Repo (steht in .gitignore); der Schlüssel geht nie an den Browser zurück,
- setzt das Modell selbst (AGENT_MODEL), der Browser kann es nicht wählen,
- begrenzt die Kosten: pro Lauf (AGENT_RUN_USD, Kopfzeile X-Agent-Run) und gesamt (AGENT_TOTAL_USD).
  Vor jeder Anfrage wird der schlimmste Fall geschätzt (Eingabe aus der Grösse der Anfrage, Ausgabe = max_tokens);
  liegt er über der Grenze, geht die Anfrage nicht ab (HTTP 402). Nach jeder Antwort zählen die echten Werte aus «usage».
  Der Gesamtstand liegt in tests/agent/out/budget.json (in .gitignore).

Start:  ANTHROPIC_API_KEY=... python3 tools/agent-proxy.py
Einstellungen (Umgebung): AGENT_MODEL (claude-sonnet-5-5), AGENT_RUN_USD (0.50), AGENT_TOTAL_USD (10),
  AGENT_PORT (8787), AGENT_MAX_TOKENS (2000), AGENT_API_VERSION (2026-10-21), AGENT_UPSTREAM (nur für Tests).
Preise und Modellname geprüft am 03.12.2026 auf platform.claude.com (Claude Sonnet 5.5: 2 USD / 10 USD pro Million Token,
  Cache schreiben 2.50, Cache lesen 0.10).
"""
import json, os, sys, threading, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRICES = {  # USD pro Million Token: Eingabe, Ausgabe, Cache schreiben (5 Min.), Cache lesen
    "claude-sonnet-5-5": {"in": 2.0, "out": 10.0, "cw": 2.5, "cr": 0.10},
}
ORIGINS = {"http://localhost:8766", "http://127.0.0.1:8766"}


def env(name, default):
    return os.environ.get(name, default)


def load_key():
    k = os.environ.get("ANTHROPIC_API_KEY", "").strip()
    if k:
        return k
    p = os.path.join(ROOT, ".env.agent")
    if os.path.exists(p):
        for line in open(p, encoding="utf-8"):
            if line.strip().startswith("ANTHROPIC_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    return ""


class Budget:
    def __init__(self, path, run_limit, total_limit):
        self.path, self.run_limit, self.total_limit = path, run_limit, total_limit
        self.lock = threading.Lock()
        self.data = {"total": 0.0, "runs": {}}
        if os.path.exists(path):
            try:
                self.data = json.load(open(path, encoding="utf-8"))
            except Exception:
                pass

    def save(self):
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        json.dump(self.data, open(self.path, "w", encoding="utf-8"), indent=1)

    def check(self, run, worst):
        with self.lock:
            spent_run = self.data["runs"].get(run, 0.0)
            if spent_run + worst > self.run_limit:
                return f"Kostengrenze pro Lauf erreicht: {spent_run:.4f} USD verbraucht, nächste Anfrage bis {worst:.4f} USD, Grenze {self.run_limit:.2f} USD."
            if self.data["total"] + worst > self.total_limit:
                return f"Gesamtbudget erreicht: {self.data['total']:.4f} USD verbraucht, Grenze {self.total_limit:.2f} USD."
            return ""

    def add(self, run, usd):
        with self.lock:
            self.data["runs"][run] = self.data["runs"].get(run, 0.0) + usd
            self.data["total"] += usd
            self.save()
            return self.data["runs"][run], self.data["total"]


def cost(price, usage):
    u = usage or {}
    return (u.get("input_tokens", 0) * price["in"] + u.get("output_tokens", 0) * price["out"]
            + u.get("cache_creation_input_tokens", 0) * price["cw"] + u.get("cache_read_input_tokens", 0) * price["cr"]) / 1e6


def make_handler(cfg, budget):
    class H(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):  # nie den Schlüssel oder Inhalte protokollieren
            sys.stderr.write("proxy: " + (fmt % args) + "\n")

        def origin_ok(self):
            o = self.headers.get("Origin")
            return o is None or o in ORIGINS  # ohne Origin: lokale Tests (curl, Python)

        def send_json(self, code, obj):
            body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            o = self.headers.get("Origin")
            if o in ORIGINS:
                self.send_header("Access-Control-Allow-Origin", o)
                self.send_header("Vary", "Origin")
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_OPTIONS(self):
            if not self.origin_ok():
                return self.send_json(403, {"error": "Origin nicht erlaubt"})
            self.send_response(204)
            o = self.headers.get("Origin")
            if o in ORIGINS:
                self.send_header("Access-Control-Allow-Origin", o)
                self.send_header("Access-Control-Allow-Methods", "POST, GET")
                self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Agent-Run")
                self.send_header("Vary", "Origin")
            self.end_headers()

        def do_GET(self):
            if not self.origin_ok():
                return self.send_json(403, {"error": "Origin nicht erlaubt"})
            if self.path == "/status":
                return self.send_json(200, {"ok": True, "model": cfg["model"], "key": bool(cfg["key"]),
                                            "run_usd": budget.run_limit, "total_usd": budget.total_limit,
                                            "spent_total": round(budget.data["total"], 4)})
            self.send_json(404, {"error": "unbekannt"})

        def do_POST(self):
            if not self.origin_ok():
                return self.send_json(403, {"error": "Origin nicht erlaubt"})
            if self.path != "/v1/messages":
                return self.send_json(404, {"error": "Nur /v1/messages"})
            if not cfg["key"]:
                return self.send_json(500, {"error": "Kein API-Schlüssel: ANTHROPIC_API_KEY setzen oder .env.agent anlegen."})
            run = (self.headers.get("X-Agent-Run") or "").strip()[:80]
            if not run:
                return self.send_json(400, {"error": "Kopfzeile X-Agent-Run fehlt (Kennung des Laufs)."})
            n = int(self.headers.get("Content-Length") or 0)
            if n > 2_000_000:
                return self.send_json(413, {"error": "Anfrage zu gross"})
            raw = self.rfile.read(n)
            try:
                req = json.loads(raw)
            except Exception:
                return self.send_json(400, {"error": "Kein gültiges JSON"})
            req["model"] = cfg["model"]  # das Modell bestimmt der Proxy
            req["max_tokens"] = min(int(req.get("max_tokens") or cfg["max_tokens"]), cfg["max_tokens"])
            price = PRICES[cfg["model"]]
            body = json.dumps(req).encode("utf-8")
            worst = (len(body) / 2.0) * price["in"] / 1e6 + req["max_tokens"] * price["out"] / 1e6  # grob: 2 Zeichen pro Token, eher zu hoch
            stop = budget.check(run, worst)
            if stop:
                return self.send_json(402, {"error": stop, "type": "budget"})
            up = urllib.request.Request(cfg["upstream"] + "/v1/messages", data=body, method="POST", headers={
                "Content-Type": "application/json",
                "Authorization": "Bearer " + cfg["key"],
                "anthropic-version": cfg["version"],
            })
            try:
                with urllib.request.urlopen(up, timeout=180) as r:
                    res = json.loads(r.read())
            except urllib.error.HTTPError as e:
                txt = e.read().decode("utf-8", "replace")[:2000]
                return self.send_json(502, {"error": f"API antwortet mit {e.code}", "detail": txt})
            except Exception as e:
                return self.send_json(502, {"error": "API nicht erreichbar: " + type(e).__name__})
            usd = cost(price, res.get("usage"))
            spent_run, spent_total = budget.add(run, usd)
            res["_proxy"] = {"usd": round(usd, 6), "run_usd": round(spent_run, 6), "total_usd": round(spent_total, 6), "model": cfg["model"]}
            self.send_json(200, res)
    return H


def main():
    model = env("AGENT_MODEL", "claude-sonnet-5-5")
    if model not in PRICES:
        sys.exit(f"Modell {model} hat keinen Preis in PRICES. Erst Preis auf platform.claude.com prüfen und eintragen.")
    cfg = {"model": model, "key": load_key(), "version": env("AGENT_API_VERSION", "2026-10-21"),
           "upstream": env("AGENT_UPSTREAM", "https://api.anthropic.com").rstrip("/"),
           "max_tokens": int(env("AGENT_MAX_TOKENS", "2000"))}
    budget = Budget(env("AGENT_BUDGET_FILE", os.path.join(ROOT, "tests", "agent", "out", "budget.json")),
                    float(env("AGENT_RUN_USD", "0.50")), float(env("AGENT_TOTAL_USD", "10")))
    port = int(env("AGENT_PORT", "8787"))
    srv = ThreadingHTTPServer(("127.0.0.1", port), make_handler(cfg, budget))
    print(f"Agent-Proxy auf http://127.0.0.1:{port} · Modell {model} · Grenze {budget.run_limit} USD pro Lauf, "
          f"{budget.total_limit} USD gesamt (verbraucht {budget.data['total']:.4f}) · Schlüssel {'vorhanden' if cfg['key'] else 'FEHLT'}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
