#!/usr/bin/env bash
# Outputs dist-extension/ (Load unpacked) and public/vaktiaks-extension.zip.
set -e
cd "$(dirname "$0")/.."
rm -rf dist-extension && cp -r extension dist-extension
# Kosovo rows come from the official BIK snapshot the app ships with, keyed MM-DD.
python3 - <<'PY'
import json
seed = json.load(open("src/lib/bik-official-seed.json", encoding="utf-8"))
keys = ["imsaku", "sabahu", "lindja", "dreka", "ikindia", "akshami", "jacia"]
rows = {f"{d['month']:02d}-{d['day']:02d}": {k: d[k] for k in keys} for d in seed["annual"]}
assert len(rows) == 366
open("dist-extension/bik-times.js", "w", encoding="utf-8").write("export default " + json.dumps(rows) + ";\n")
PY
bun build src/lib/albania-times.ts --format esm --outfile dist-extension/albania-times.js >/dev/null
cp public/vaktiaks-icon-192.png dist-extension/icon-192.png
cp public/vaktiaks-icon-512.png dist-extension/icon-512.png
rm -f public/vaktiaks-extension.zip
(cd dist-extension && (command -v zip >/dev/null && zip -qr ../public/vaktiaks-extension.zip . || nix run nixpkgs#zip -- -qr ../public/vaktiaks-extension.zip .))
echo "Extension ready in dist-extension/"
