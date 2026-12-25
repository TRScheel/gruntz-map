#!/usr/bin/env bash
set -euo pipefail
root="$(cd -- "$(dirname -- "$0")" && pwd)"
python="$root/.venv/bin/python"
if [[ ! -x "$python" ]]; then
  echo "Run packet-log/setup_replay.sh first." >&2
  exit 1
fi
exec "$python" "$root/packet-log/gruntz_toolbox.py"
