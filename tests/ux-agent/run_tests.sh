#!/bin/sh
# UX-Agent ohne Sprachmodell: Sperren, Dienst, ui.py, Testlauf mit Stellvertreter, Probe, Referenzwege. Keine Kosten.
# Braucht den Server im Repo: python3 -m http.server 8766 --bind 127.0.0.1
cd "$(dirname "$0")/../.." || exit 1
rc=0
echo "== Sperren, Dienst, ui.py, Auswertung, Probe"; python3 tests/ux-agent/test_ui.py > /tmp/uxtest.log 2>&1 || { cat /tmp/uxtest.log; rc=1; }; grep -c "^OK" /tmp/uxtest.log
echo "== Referenzwege (alle 8 Ziele, Zustand geprüft)"; python3 tests/ux-agent/referenz.py > /tmp/uxref.log 2>&1 || { cat /tmp/uxref.log; rc=1; }; grep "^| [1-8] " /tmp/uxref.log
exit $rc
