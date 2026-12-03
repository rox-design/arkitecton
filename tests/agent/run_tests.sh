#!/bin/sh
# Agenten-Sandbox ohne Sprachmodell: Proxy, Werkzeuge mit Sperren, Vergleichslinie (nur Regel). Keine Kosten.
# Braucht den lokalen Server im Repo: python3 -m http.server 8766
cd "$(dirname "$0")/../.." || exit 1
rc=0
echo "== Proxy";        python3 -W ignore tests/agent/test_proxy.py || rc=1
echo "== Werkzeuge";    python3 tests/agent/test_tools.py || rc=1
echo "== Vergleichslinie (nur Regel)"; python3 tests/agent/run.py || rc=1
exit $rc
