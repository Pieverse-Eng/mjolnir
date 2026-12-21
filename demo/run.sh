#!/usr/bin/env bash
# Runs the offline demo (demo/README.md). Setup messages go to stderr, the transcript to stdout.
set -euo pipefail

demo="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(dirname "$demo")"
python="${PYTHON:-python3}"

say() { printf 'demo: %s\n' "$*" >&2; }
need() {
	command -v "$1" >/dev/null 2>&1 || {
		say "$1 not found: $2"
		exit 2
	}
}

need "$python" "Python 3.11 to 3.13 is required (set PYTHON to choose one)"
need node "Node 22.18 or newer is required"
need bun "bun is required to build host/"
"$python" -c 'import sys; sys.exit(not (3, 11) <= sys.version_info[:2] <= (3, 13))' || {
	say "Python 3.11 to 3.13 is required, found $("$python" --version 2>&1) (set PYTHON to choose one)"
	exit 2
}
node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 18) ? 0 : 1)' || {
	say "Node 22.18 or newer is required, found $(node --version)"
	exit 2
}

venv="$demo/.venv"
if ! "$venv/bin/python" -c 'import cryptography, yaml; assert cryptography.__version__ == "50.0.0"' >/dev/null 2>&1; then
	say "installing cryptography 50.0.0 and PyYAML 6.0.3 into demo/.venv"
	"$python" -m venv "$venv"
	"$venv/bin/python" -m pip install --quiet --disable-pip-version-check cryptography==50.0.0 pyyaml==6.0.3 >&2
fi
if [ ! -d "$repo/host/node_modules" ]; then
	say "installing host/ (bun install --frozen-lockfile)"
	(cd "$repo/host" && bun install --frozen-lockfile >&2)
fi
if [ ! -f "$repo/host/dist/index.js" ]; then
	say "building host/dist"
	(cd "$repo/host" && bun run build >&2)
fi

exec "$venv/bin/python" -B "$demo/demo.py"
