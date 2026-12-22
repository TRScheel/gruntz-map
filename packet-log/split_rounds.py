#!/usr/bin/env python3
"""Split one completed packet JSONL session into per-round files."""

import argparse
import base64
import json
import re
import sys
from pathlib import Path


MAP_ID = re.compile(r"\b[A-Z]{2,}\d{2,}\b")
ROUND_START_MESSAGES = {"MapAssigned", "SpawnGrant"}


def assigned_map(row):
    if row.get("message") != "MapAssigned":
        return None
    if row.get("map_id"):
        return row["map_id"]
    try:
        payload = base64.b64decode(row.get("payload_b64", ""), validate=False).decode("latin1")
    except (ValueError, TypeError):
        return None
    match = MAP_ID.search(payload)
    return match.group(0) if match else None


def segment_starts(source):
    starts = [(0, None, False)]
    round_ends = 0
    ended_round = False
    current_map = None
    offset = 0
    with source.open("rb") as stream:
        for line in stream:
            try:
                row = json.loads(line)
            except (json.JSONDecodeError, UnicodeDecodeError):
                offset += len(line)
                continue

            message = row.get("message")
            begins_round = row.get("direction") == "server>client" and message in ROUND_START_MESSAGES
            if ended_round and begins_round and offset > starts[-1][0]:
                starts.append((offset, current_map, message == "MapAssigned"))
                ended_round = False

            new_map = assigned_map(row)
            if new_map:
                current_map = new_map
            if row.get("direction") == "server>client" and message == "RoundEndReport":
                round_ends += 1
                ended_round = True
            offset += len(line)
    return starts, round_ends


def split_session(source, archive_dir):
    starts, round_ends = segment_starts(source)
    if not round_ends:
        # An interrupted round still has useful boundaries if it reached a map assignment or spawn.
        has_game_start = False
        with source.open("rb") as stream:
            for line in stream:
                try:
                    row = json.loads(line)
                except (json.JSONDecodeError, UnicodeDecodeError):
                    continue
                if row.get("direction") == "server>client" and row.get("message") in ROUND_START_MESSAGES:
                    has_game_start = True
                    break
        if not has_game_start:
            return []

    if not starts:
        return []
    out_paths = [source.with_name(f"{source.stem}-round-{i + 1:02d}.jsonl") for i in range(len(starts))]
    if any(path.exists() for path in out_paths):
        raise FileExistsError("A round output already exists; refusing to overwrite it.")
    archive_dir.mkdir(parents=True, exist_ok=True)
    archived_log = archive_dir / source.name
    pcap = source.with_suffix(".pcap")
    archived_pcap = archive_dir / pcap.name
    if archived_log.exists() or (pcap.exists() and archived_pcap.exists()):
        raise FileExistsError("An archived session file already exists; refusing to overwrite it.")

    staged = []
    try:
        with source.open("rb") as stream:
            for index, (start, inherited_map, starts_with_map) in enumerate(starts):
                stop = starts[index + 1][0] if index + 1 < len(starts) else source.stat().st_size
                stream.seek(start)
                first_line = stream.readline()
                try:
                    first_row = json.loads(first_line)
                except (json.JSONDecodeError, UnicodeDecodeError):
                    first_row = {}
                stream.seek(start)
                temp_path = source.with_name(f".{source.stem}-round-{index + 1:02d}.jsonl.tmp")
                with temp_path.open("wb") as output:
                    if inherited_map and not starts_with_map:
                        marker = {
                            "time": first_row.get("time"), "direction": "server>client", "kind": "capture_metadata",
                            "message": "MapAssigned", "map_id": inherited_map,
                        }
                        output.write((json.dumps(marker, separators=(",", ":")) + "\n").encode())
                    remaining = stop - start
                    while remaining > 0:
                        block = stream.read(min(1024 * 1024, remaining))
                        if not block:
                            break
                        output.write(block)
                        remaining -= len(block)
                staged.append((temp_path, out_paths[index]))
        for temp_path, out_path in staged:
            temp_path.replace(out_path)

        source.replace(archived_log)
        if pcap.exists():
            pcap.replace(archived_pcap)
        return out_paths
    except Exception:
        for temp_path, _ in staged:
            temp_path.unlink(missing_ok=True)
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("jsonl", type=Path, help="completed session JSONL file")
    parser.add_argument("--archive-dir", type=Path, help="where to keep the original session JSONL and pcap")
    args = parser.parse_args()
    if not args.jsonl.is_file():
        parser.error(f"not a file: {args.jsonl}")
    archive_dir = args.archive_dir or args.jsonl.parent / "sessions"
    try:
        parts = split_session(args.jsonl, archive_dir)
    except (OSError, ValueError) as error:
        print(f"Could not split {args.jsonl}: {error}", file=sys.stderr)
        return 1
    if not parts:
        print(f"No game start/end markers found; kept {args.jsonl}")
        return 0
    print(f"Split {args.jsonl.name} into {len(parts)} round log(s):")
    for part in parts:
        print(f"  {part}")
    print(f"Original session moved to {archive_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
