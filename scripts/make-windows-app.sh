#!/bin/sh
# Builds the Windows app, an experimental preview (D1162, #270): one zip with DucterApp.exe in it.
#
#   scripts/make-windows-app.sh             # dist/ducter-app-<version>-windows-x64.zip
#   scripts/make-windows-app.sh OUTDIR
#
# Runs on a Mac or Linux: the app is pure Go (no cgo). Needs Go and zip; nothing outside OUTDIR changes.
# The icon, the manifest (every scale, long paths) and the version Windows shows come from MyGo's own
# builder, from the version of it that go.mod pins.
#
# It is not signed: the first launch shows Windows SmartScreen's warning, and docs/windows-app.md says
# so. The release's SHA256SUMS.txt is how a person checks the download.
#
#   DUCTER_VERSION     the app's version instead of packages/cli/package.json's
set -eu

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/dist}"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
VERSION="${DUCTER_VERSION:-$(sed -n 's/^ *"version": *"\([^"]*\)".*/\1/p' "$ROOT/packages/cli/package.json" | head -1)}"
COMMIT="$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo unknown)"
APP="$ROOT/apps/desktop"
WORK="$(mktemp -d)"
# MyGo's builder reads mygo.json beside the program; it is written for the build and gone after it.
trap 'rm -rf "$WORK" "$APP/mygo.json"' EXIT INT TERM
[ ! -e "$APP/mygo.json" ] || { echo "make-windows-app.sh: $APP/mygo.json exists; it would be overwritten." >&2; trap - EXIT; exit 1; }

cd "$APP"
go run ./cmd/appicon -in "$ROOT/design/art/assets/alpha/ducter_idle.png" -out "$WORK/icon.png"
cat >"$APP/mygo.json" <<JSON
{
  "name": "Ducter",
  "slug": "ducter-app",
  "identifier": "co.nowledge.ducter",
  "version": "$VERSION",
  "copyright": "The Ducter authors",
  "icon": "$WORK/icon.png",
  "out": "$WORK/out"
}
JSON
# Built inside its own module, whose go.sum covers what the builder needs and the app doesn't.
go mod download github.com/egoist/mygo
(cd "$(go list -m -f '{{.Dir}}' github.com/egoist/mygo)" && go build -o "$WORK/mygo" ./cmd/mygo)
MYGO_LDFLAGS="-X main.version=$VERSION -X main.commit=$COMMIT" \
  "$WORK/mygo" build -platform windows/amd64 -skip-installer
exe="$(find "$WORK/out" -name '*.exe' -type f | head -1)"
[ -n "$exe" ] || { echo "make-windows-app.sh: no program was built." >&2; exit 1; }
mkdir "$WORK/zip"
# Never Ducter.exe: Windows takes that for the worker's ducter.exe when both are in one folder.
cp "$exe" "$WORK/zip/DucterApp.exe"
zip="$OUT/ducter-app-$VERSION-windows-x64.zip"
rm -f "$zip"
(cd "$WORK/zip" && zip -q "$zip" DucterApp.exe)
ls -l "$zip"
