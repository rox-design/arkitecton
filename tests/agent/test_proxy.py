#!/usr/bin/env python3
"""Tests des lokalen Proxys (tools/agent-proxy.py) gegen eine nachgestellte API, ohne echten Schlüssel und ohne Kosten."""
import json, os, socket, subprocess, sys, tempfile, threading, time, unittest, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SEEN = []


class Upstream(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        SEEN.append({"headers": dict(self.headers), "body": body})
        res = {"id": "msg_x", "role": "assistant", "stop_reason": "end_turn", "content": [{"type": "text", "text": "ok"}],
               "usage": {"input_tokens": 1000, "output_tokens": 1000}}  # 0.002 + 0.010 = 0.012 USD
        out = json.dumps(res).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def start_proxy(key="test-key-123", run="0.05", total="0.08"):
    port = free_port()
    tmp = tempfile.mkdtemp()
    env = dict(os.environ, ANTHROPIC_API_KEY=key, AGENT_PORT=str(port), AGENT_UPSTREAM=f"http://127.0.0.1:{UP_PORT}",
               AGENT_RUN_USD=run, AGENT_TOTAL_USD=total, AGENT_BUDGET_FILE=os.path.join(tmp, "budget.json"), AGENT_MAX_TOKENS="1000")
    pr = subprocess.Popen([sys.executable, os.path.join(ROOT, "tools", "agent-proxy.py")], env=env, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    for _ in range(50):
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/status", timeout=0.5)
            break
        except Exception:
            time.sleep(0.1)
    pr.budget = os.path.join(tmp, "budget.json")
    return pr, port


def call(port, path="/v1/messages", body=None, headers=None, method="POST"):
    data = json.dumps(body if body is not None else {"max_tokens": 5000, "model": "anderes-modell", "messages": [{"role": "user", "content": "hi"}]}).encode() if method == "POST" else None
    rq = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=data, method=method, headers={"Content-Type": "application/json", **(headers or {})})
    try:
        with urllib.request.urlopen(rq, timeout=5) as r:
            return r.status, dict(r.headers), json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), json.loads(e.read() or b"{}")


class ProxyTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pr, cls.port = start_proxy()

    @classmethod
    def tearDownClass(cls):
        cls.pr.terminate()

    def test_status_ohne_schluessel_im_text(self):
        c, h, j = call(self.port, "/status", method="GET")
        self.assertEqual(c, 200)
        self.assertTrue(j["key"])
        self.assertNotIn("test-key-123", json.dumps(j))

    def test_nur_lokale_herkunft(self):
        c, h, j = call(self.port, headers={"Origin": "https://evil.example", "X-Agent-Run": "r0"})
        self.assertEqual(c, 403)
        c, h, j = call(self.port, "/status", method="GET", headers={"Origin": "http://localhost:8766"})
        self.assertEqual(h.get("Access-Control-Allow-Origin"), "http://localhost:8766")

    def test_lauf_kennung_noetig(self):
        c, h, j = call(self.port)
        self.assertEqual(c, 400)

    def test_weiterleitung_modell_und_grenzen(self):
        SEEN.clear()
        c, h, j = call(self.port, headers={"X-Agent-Run": "r1"})
        self.assertEqual(c, 200)
        up = SEEN[-1]
        self.assertEqual(up["headers"].get("Authorization"), "Bearer test-key-123")
        self.assertEqual(up["body"]["model"], "claude-sonnet-5-5")  # der Browser bestimmt das Modell nicht
        self.assertEqual(up["body"]["max_tokens"], 1000)  # auf AGENT_MAX_TOKENS begrenzt
        self.assertAlmostEqual(j["_proxy"]["usd"], 0.012, places=6)
        self.assertNotIn("test-key-123", json.dumps(j))

    def test_grenze_pro_lauf_vorher_erzwungen(self):
        codes = [call(self.port, headers={"X-Agent-Run": "r2"})[0] for _ in range(6)]
        self.assertIn(402, codes)
        c, h, j = call(self.port, headers={"X-Agent-Run": "r2"})
        self.assertEqual(c, 402)
        self.assertIn("pro Lauf", j["error"])
        budget = json.load(open(self.pr.budget))
        self.assertLessEqual(budget["runs"]["r2"], 0.05)


class GesamtTest(unittest.TestCase):
    def test_gesamtbudget_ueber_mehrere_laeufe(self):
        pr, port = start_proxy(run="0.05", total="0.04")
        try:
            codes = [call(port, headers={"X-Agent-Run": f"g{i}"})[0] for i in range(5)]
            self.assertIn(402, codes)
            c, h, j = call(port, headers={"X-Agent-Run": "g9"})
            self.assertIn("Gesamtbudget", j["error"])
        finally:
            pr.terminate()

    def test_ohne_schluessel(self):
        pr, port = start_proxy(key="")
        try:
            if os.path.exists(os.path.join(ROOT, ".env.agent")):
                self.skipTest(".env.agent vorhanden")
            c, h, j = call(port, headers={"X-Agent-Run": "k"})
            self.assertEqual(c, 500)
        finally:
            pr.terminate()

    def test_nur_auf_127001(self):
        pr, port = start_proxy()
        try:
            u = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            u.connect(("10.255.255.255", 1))  # sendet nichts, liefert nur die eigene Adresse im Netz
            ip = u.getsockname()[0]
            u.close()
            if ip.startswith("127."):
                self.skipTest("keine Netzadresse ausser 127.0.0.1")
            s = socket.socket()
            s.settimeout(1)
            self.assertNotEqual(s.connect_ex((ip, port)), 0, f"Proxy über {ip} erreichbar")
            s.close()
            self.assertEqual(call(port, "/status", method="GET")[0], 200)
        finally:
            pr.terminate()


class BrowserTest(unittest.TestCase):
    def test_app_ruft_proxy_mit_cors(self):
        """Der echte Weg aus dem Browser: Vorabfrage (CORS), Kennung des Laufs, Antwort mit Kosten. Proxy auf Port 8787 nötig."""
        from playwright.sync_api import sync_playwright
        env = dict(os.environ, ANTHROPIC_API_KEY="test-key-123", AGENT_PORT="8787", AGENT_UPSTREAM=f"http://127.0.0.1:{UP_PORT}",
                   AGENT_BUDGET_FILE=os.path.join(tempfile.mkdtemp(), "budget.json"))
        pr = subprocess.Popen([sys.executable, os.path.join(ROOT, "tools", "agent-proxy.py")], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            time.sleep(0.8)
            if pr.poll() is not None:
                self.skipTest("Port 8787 belegt (läuft schon ein Proxy?)")
            with sync_playwright() as p:
                b = p.chromium.launch()
                pg = b.new_page()
                pg.goto("http://localhost:8766/app/?raum=agentproxy&entwurf=agent")
                pg.wait_for_timeout(1200)
                r = pg.evaluate("agCase('bkb','B','agent').then(r=>({stop:r.stop,usd:r.usd,log:r.log.length}))")
                b.close()
            self.assertAlmostEqual(r["usd"], 0.012, places=6)
            self.assertIn("ohne finish", r["stop"])
        finally:
            pr.terminate()


UP_PORT = free_port()
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", UP_PORT), Upstream).serve_forever, daemon=True).start()

if __name__ == "__main__":
    unittest.main(verbosity=2)
