#!/usr/bin/env python3
"""Split one completed packet JSONL session into per-round files."""

import argparse
import base64
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path


MAP_ID = re.compile(r"\b[A-Z]{2,}\d{2,}\b")
ROUND_START_MESSAGES = {"MapAssigned", "SpawnGrant"}
ROUND_END_SUMMARY_MESSAGES = {
    "RoundEndReport", "RoundEndManifest", "RoundEndLastWords",
    "RoundEndPromotions", "RoundEndAwards",
}
WORLD_MESSAGES = {"ChunkDeltas", "ChunkDeltasReplay", "ChunkKeyframe", "ChunkKeyframeLz4", "VehiclePoses"}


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


def segment_starts(source, limit=None, finalize_pending=True):
    """Return complete round byte ranges, excluding lobby and post-game traffic."""
    limit = source.stat().st_size if limit is None else limit
    segments = []
    round_start = None
    round_end = None
    awaiting_summary = False
    current_map = None
    offset = 0
    with source.open("rb") as stream:
        while offset < limit:
            line = stream.readline(limit - offset)
            if not line:
                break
            try:
                row = json.loads(line)
            except (json.JSONDecodeError, UnicodeDecodeError):
                offset += len(line)
                continue

            message = row.get("message")
            begins_round = row.get("direction") == "server>client" and message in ROUND_START_MESSAGES
            if awaiting_summary and begins_round:
                if round_start is not None and round_end is not None:
                    segments.append((round_start, round_end, current_map))
                round_start = offset
                round_end = None
                awaiting_summary = False
            elif awaiting_summary and row.get("direction") == "server>client" and message in WORLD_MESSAGES:
                if round_start is not None and round_end is not None:
                    segments.append((round_start, round_end, current_map))
                round_start = None
                round_end = None
                awaiting_summary = False
            elif awaiting_summary and row.get("direction") == "server>client" and message in ROUND_END_SUMMARY_MESSAGES:
                round_end = offset + len(line)
            if begins_round and round_start is None:
                round_start = offset

            new_map = assigned_map(row)
            if new_map:
                current_map = new_map
            if row.get("direction") == "server>client" and message == "RoundEndReport":
                round_end = offset + len(line)
                awaiting_summary = True
            offset += len(line)
    if finalize_pending and awaiting_summary and round_start is not None and round_end is not None:
        segments.append((round_start, round_end, current_map))
    return segments, limit


def round_stamp(stream, start, stop):
    stream.seek(start)
    fallback = None
    while stream.tell() < stop:
        line = stream.readline(stop - stream.tell())
        if not line:
            break
        try:
            row = json.loads(line)
        except (json.JSONDecodeError, UnicodeDecodeError):
            continue
        fallback = fallback or row.get("time")
        if row.get("direction") == "server>client" and row.get("message") in ROUND_START_MESSAGES:
            return row.get("time") or fallback
    return fallback


def timestamp_name(value):
    try:
        date = datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)
    except (AttributeError, ValueError):
        return None
    return f"gruntz-{date.strftime('%Y%m%dT%H%M%SZ')}.jsonl"


def split_session(source, archive_dir, keep_source=False, finalize_pending=True):
    snapshot_size = source.stat().st_size
    segments, snapshot_size = segment_starts(source, snapshot_size, finalize_pending)
    if not segments:
        return []
    out_paths = []
    with source.open("rb") as stream:
        for index, (start, stop, _round_map) in enumerate(segments):
            stamp = timestamp_name(round_stamp(stream, start, stop))
            if not stamp:
                raise ValueError(f"Could not determine a round start time for round {index + 1}.")
            out_paths.append(source.with_name(stamp))
    if not keep_source:
        archive_dir.mkdir(parents=True, exist_ok=True)
    archived_log = archive_dir / source.name
    pcap = source.with_suffix(".pcap")
    archived_pcap = archive_dir / pcap.name
    if not keep_source and (archived_log.exists() or (pcap.exists() and archived_pcap.exists())):
        raise FileExistsError("An archived session file already exists; refusing to overwrite it.")

    staged = []
    written_paths = []
    try:
        with source.open("rb") as stream:
            for index, (start, stop, _round_map) in enumerate(segments):
                out_path = out_paths[index]
                if out_path.exists():
                    continue
                stream.seek(start)
                stream.seek(start)
                temp_path = out_path.with_name(f".{out_path.name}.tmp")
                with temp_path.open("wb") as output:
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
            written_paths.append(out_path)

        if not keep_source:
            source.replace(archived_log)
            if pcap.exists():
                pcap.replace(archived_pcap)
        return written_paths
    except Exception:
        for temp_path, _ in staged:
            temp_path.unlink(missing_ok=True)
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("jsonl", type=Path, help="completed session JSONL file")
    parser.add_argument("--archive-dir", type=Path, help="where to keep the original session JSONL and pcap")
    parser.add_argument("--snapshot", action="store_true", help="split the rounds currently in the log without moving the live session files")
    parser.add_argument("--build-script", type=Path, help="build replay artifacts for newly split round files")
    parser.add_argument("--prerender", action="store_true", help="add a four-floor MP4 after replay artifacts are built")
    parser.add_argument("--watch", action="store_true", help="keep checking an active JSONL capture for newly completed rounds")
    parser.add_argument("--interval", type=float, default=15, help="seconds between checks in --watch mode")
    args = parser.parse_args()
    if not args.jsonl.is_file():
        parser.error(f"not a file: {args.jsonl}")
    archive_dir = args.archive_dir or args.jsonl.parent / "sessions"
    if args.watch:
        import time
        print(f"Watching {args.jsonl} for completed rounds every {args.interval:g}s", flush=True)
        cursor = 0
        pending = b""
        last_end_packet_at = None
        report_quiet_seconds = max(10, args.interval)
        try:
            while True:
                size = args.jsonl.stat().st_size
                if size > cursor:
                    with args.jsonl.open("rb") as stream:
                        stream.seek(cursor)
                        while cursor < size:
                            block = stream.read(min(8 * 1024 * 1024, size - cursor))
                            if not block:
                                break
                            cursor += len(block)
                            pending += block
                            lines = pending.split(b"\n")
                            pending = lines.pop()
                            for line in lines:
                                try:
                                    row = json.loads(line)
                                except (json.JSONDecodeError, UnicodeDecodeError):
                                    continue
                                if row.get("direction") == "server>client" and row.get("message") in ROUND_END_SUMMARY_MESSAGES:
                                    last_end_packet_at = time.monotonic()
                # The server may send no more world updates after the post-round
                # summary. Publish after its packet burst settles so an idle lobby
                # does not leave the latest completed round invisible until another round starts.
                finalize = last_end_packet_at is not None and time.monotonic() - last_end_packet_at >= report_quiet_seconds
                parts = split_session(args.jsonl, archive_dir, keep_source=True, finalize_pending=finalize) if finalize else []
                if finalize:
                    last_end_packet_at = None
                if parts:
                    print(f"Created {len(parts)} completed round log(s):", flush=True)
                    for part in parts:
                        print(f"  {part}", flush=True)
                    if args.build_script:
                        command = ["node", str(args.build_script.resolve()), *(str(part.resolve()) for part in parts)]
                        if args.prerender:
                            command.append("--prerender")
                        subprocess.run(command, check=True)
                time.sleep(max(2, args.interval))
        except KeyboardInterrupt:
            return 0
    try:
        parts = split_session(args.jsonl, archive_dir, keep_source=args.snapshot)
    except (OSError, ValueError) as error:
        print(f"Could not split {args.jsonl}: {error}", file=sys.stderr)
        return 1
    if not parts:
        print(f"No new completed round files to create from {args.jsonl}")
        return 0
    print(f"Created {len(parts)} round log(s):")
    for part in parts:
        print(f"  {part}")
    if args.build_script:
        command = ["node", str(args.build_script.resolve()), *(str(part.resolve()) for part in parts)]
        if args.prerender:
            command.append("--prerender")
        subprocess.run(command, check=True)
    if args.snapshot:
        print("Kept the session files in place for ongoing capture.")
    else:
        print(f"Original session moved to {archive_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
