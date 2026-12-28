#!/bin/bash
cd "$(dirname "$0")/game" || exit 1
P=8095
if command -v python3 >/dev/null 2>&1 && python3 -c 1 >/dev/null 2>&1; then
  (sleep 1; open "http://localhost:$P") &
  echo "Final Furlong is at http://localhost:$P  -  close this window to stop."
  python3 -m http.server $P --bind 127.0.0.1
elif command -v node >/dev/null 2>&1; then
  (sleep 1; open "http://localhost:$P") &
  node ../serve.js $P
else
  echo "Python and Node.js were not found. Opening the single-file version instead."
  open "../Final-Furlong-Graphics-Update.html"
fi
