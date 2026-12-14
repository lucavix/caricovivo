#!/bin/sh
# Prepara la copia da pubblicare: ./publish.sh /cartella/di/destinazione
# Copia index.html, js/ e assets/ e aggiunge ?v=<impronta> agli script, così un sito che mette i .js
# in cache per mesi serve comunque la versione nuova dopo ogni pubblicazione.
set -e
src="$(cd "$(dirname "$0")/.." && pwd)"; dst="$1"
[ -n "$dst" ] || { echo "uso: $0 destinazione"; exit 1; }
v=$(cat "$src"/js/*.js "$src"/index.html | sha1sum | cut -c1-10)
mkdir -p "$dst"; rm -rf "$dst/js" "$dst/assets"
cp -r "$src/js" "$src/assets" "$dst/"
sed "s/\(src=\"js\/[a-z]*\.js\)\"/\1?v=$v\"/" "$src/index.html" > "$dst/index.html"
echo "pubblicato in $dst (versione $v)"
