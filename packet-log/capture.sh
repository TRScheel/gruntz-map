#!/usr/bin/env bash
set -euo pipefail

if [[ $# -gt 2 ]]; then
  echo "Usage: $0 [server-ip-or-url] [server-port]" >&2
  exit 2
fi

server_input="${1:-uswest.playgruntz.net}"
server_port="${2:-}"
server_ip="$(python3 "$(dirname -- "$0")/capture_common.py" "$server_input")"
capture_dir="$(cd -- "$(dirname -- "$0")" && pwd)/captures"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"

# Ask before starting the watcher and status UI. If the user declines, there
# are no child processes or partial capture files to clean up.
sudo -v
mkdir -p "$capture_dir"
pcap_path="$capture_dir/gruntz-$stamp.pcap"
log_path="$capture_dir/gruntz-$stamp.jsonl"
status_log="$capture_dir/gruntz-$stamp.status.log"
active_marker="$capture_dir/.active-capture.json"
printf '{"paths":["%s","%s"]}\n' "$log_path" "$pcap_path" > "$active_marker"

if [[ -n "$server_port" ]]; then
  filter="udp and host $server_ip and port $server_port"
else
  filter="udp and host $server_ip"
fi
decode_args=(--pcap - --server "$server_ip" --include-raw)
if [[ -n "$server_port" ]]; then
  decode_args+=(--port "$server_port")
fi

echo "Capturing only UDP traffic to/from $server_ip${server_port:+:$server_port}."
echo "Pcap: $pcap_path"
echo "Event log: $log_path"
echo "Press Ctrl-C to stop. No packets are sent or modified."

# Publish completed rounds while capture stays active. The watcher uses snapshots,
# so it never moves the live JSONL/pcap files; finalization below archives them.
python3 "$(dirname -- "$0")/split_rounds.py" "$log_path" --watch --interval 15 \
  --build-script "$(dirname -- "$0")/../scripts/build-replay.mjs" --prerender >"$status_log" 2>&1 &
watcher_pid=$!
python3 "$(dirname -- "$0")/logger_ui.py" "$log_path" "$pcap_path" "$capture_dir" "$status_log" &
ui_pid=$!
stop_children() {
  kill "$watcher_pid" 2>/dev/null || true
  wait "$watcher_pid" 2>/dev/null || true
  kill "$ui_pid" 2>/dev/null || true
  wait "$ui_pid" 2>/dev/null || true
  if [[ -t 1 ]]; then printf '\033[?25h\033[0m\n'; fi
}
trap 'stop_children; rm -f "$active_marker"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

set +e
sudo tcpdump -i any -nn -s 0 -U -w - "$filter" \
  | tee "$pcap_path" \
  | python3 "$(dirname -- "$0")/decode.py" "${decode_args[@]}" \
  | tee "$log_path" >/dev/null
result=${PIPESTATUS[0]}
set -e

if [[ $result -ne 0 && $result -ne 130 ]]; then
  echo "tcpdump exited with status $result" >&2
  exit "$result"
fi

stop_children
trap - EXIT INT TERM

python3 "$(dirname -- "$0")/split_rounds.py" "$log_path" --archive-dir "$capture_dir/sessions" \
  --build-script "$(dirname -- "$0")/../scripts/build-replay.mjs" --prerender
rm -f "$active_marker"
python3 "$(dirname -- "$0")/replay_storage.py" --apply
