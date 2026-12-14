#!/usr/bin/env bash
# Fotografa il gioco con Chrome headless.
# Uso: .memory/shot.sh [bot] [secondi] [file.png]      partita con bot dopo tot secondi
#      .memory/shot.sh '?intro=2&t=8' [file.png]        qualunque combinazione di parametri di debug
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
if [[ "${1:-}" == \?* ]]; then query="$1"; out="${2:-$here/shot.png}"
else query="?bot=${1:-2}&ff=${2:-40}"; out="${3:-$here/shot.png}"; fi
google-chrome --headless=new --disable-gpu --hide-scrollbars --window-size=1280,720 \
  --virtual-time-budget=4000 --screenshot="$out" \
  "file://$here/../index.html$query" 2>/dev/null
echo "$out"
