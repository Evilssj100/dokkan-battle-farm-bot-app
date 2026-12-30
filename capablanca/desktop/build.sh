#!/bin/sh
# Builds the Windows program into desktop/dist. Needs Go, and go-winres on the PATH:
#   go install github.com/tc-hib/go-winres@v0.3.3
set -eu
cd "$(dirname "$0")"
rm -rf site && mkdir -p site dist
cp -r ../css ../js ../data ../vendor fonts site/
cp desktop.js site/
python3 - <<'PY'
import re
s = open('../index.html').read()
s, a = re.subn(r'<link rel="preconnect"[^>]*>\n', '', s)
s, b = re.subn(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com/[^"]*">', '<link rel="stylesheet" href="fonts/fonts.css">', s)
s, c = re.subn(r'<meta name="claude:search"[^>]*>\n', '', s)
s, d = re.subn(r'(<script type="module")', r'<script src="desktop.js"></script>\n\1', s)
assert (a, b, c, d) == (1, 1, 1, 1), 'index.html changed: update build.sh'
open('site/index.html', 'w').write(s)
PY
go-winres make --in winres/winres.json --arch amd64
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -tags desktop,production -ldflags "-H windowsgui" -o "dist/Think like Capablanca.exe" .
ls -la dist
