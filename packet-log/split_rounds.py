#!/usr/bin/env python3
"""Split one completed packet JSONL session into per-round files."""

import argparse
import base64
import hashlib
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path


MAP_ID = re.compile(r"\b[A-Z]{2,}\d{2,}\b")
ROUND_START_MESSAGES = {"MapAssigned", "SpawnGrant"}
JOIN_RESPONSE_MESSAGE = "JoinResponse"
ROUND_END_SUMMARY_MESSAGES = {
    "RoundEndReport", "RoundEndManifest", "RoundEndLastWords",
    "RoundEndPromotions", "RoundEndAwards", "RoundEndLooks",
}
WORLD_MESSAGES = {"ChunkDeltas", "ChunkDeltasReplay", "ChunkKeyframe", "ChunkKeyframeLz4", "VehiclePoses"}
DISCONNECT_MESSAGES = {"RakNetDisconnectionNotification", "RakNetConnectionLost"}
STORAGE_SCRIPT = Path(__file__).with_name("replay_storage.py")


def apply_storage_limits(protected=None):
    command = [sys.executable, str(STORAGE_SCRIPT), "--apply"]
    if protected is not None:
        for path in protected:
            command.extend(["--protect", str(path.resolve())])
    subprocess.run(command, check=True)


def assigned_map(row):
    message = row.get("message")
    if message == JOIN_RESPONSE_MESSAGE:
        try:
            payload = base64.b64decode(row.get("payload_b64", ""), validate=False)
            length_offset = 18
            if len(payload) < length_offset + 2:
                return None
            map_length = int.from_bytes(payload[length_offset:length_offset + 2], "little")
            map_offset = length_offset + 2
            map_id = payload[map_offset:map_offset + map_length].decode("ascii")
            return map_id if MAP_ID.fullmatch(map_id) else None
        except (ValueError, UnicodeDecodeError, TypeError):
            return None
    if message != "MapAssigned":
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
    latest_join_response = None
    first_world_offset = None
    played_round = False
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
            is_world = row.get("direction") == "server>client" and message in WORLD_MESSAGES
            is_disconnect = message in DISCONNECT_MESSAGES
            if row.get("direction") == "server>client" and message == "SpawnGrant":
                played_round = True
            if row.get("direction") == "server>client":
                for chunk_row in row.get("chunks", []):
                    for event in chunk_row.get("events", []):
                        if event.get("event") == "RoundPhase" and event.get("phase", 0) > 0:
                            played_round = True
            if is_world and first_world_offset is None:
                first_world_offset = offset
            if awaiting_summary and begins_round:
                if round_start is not None and round_end is not None:
                    segments.append((round_start, round_end, current_map, latest_join_response))
                round_start = offset
                round_end = None
                awaiting_summary = False
                first_world_offset = None
                played_round = message == "SpawnGrant"
            elif awaiting_summary and row.get("direction") == "server>client" and message in ROUND_END_SUMMARY_MESSAGES:
                round_end = offset + len(line)
            if begins_round and round_start is None:
                round_start = offset

            # Some captures begin after the round-start message. The first
            # replicated world update is still a valid replay start, provided
            # a server end-of-round results message later closes it.
            if row.get("direction") == "server>client" and message in ROUND_END_SUMMARY_MESSAGES:
                if round_start is None and first_world_offset is not None:
                    round_start = first_world_offset
                if round_start is not None:
                    round_end = offset + len(line)
                    awaiting_summary = True

            # A client can leave without receiving the server's post-round
            # summary burst. Only finalize when the stream proves it entered
            # play, so closing the logger from the lobby cannot produce a replay.
            if is_disconnect and round_start is None and first_world_offset is not None and played_round:
                round_start = first_world_offset
            if is_disconnect and round_start is not None and played_round and not awaiting_summary:
                segments.append((round_start, offset + len(line), current_map, latest_join_response))
                round_start = None
                round_end = None
                first_world_offset = None
                played_round = False

            new_map = assigned_map(row)
            if new_map:
                current_map = new_map
            if row.get("direction") == "server>client" and message == JOIN_RESPONSE_MESSAGE:
                latest_join_response = line
            offset += len(line)
    if finalize_pending and awaiting_summary and round_start is not None and round_end is not None:
        segments.append((round_start, round_end, current_map, latest_join_response))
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


def same_range(stream, start, stop, path, prefix=b""):
    if not path.is_file() or path.stat().st_size != stop - start + len(prefix):
        return False
    source_hash = hashlib.sha256()
    source_hash.update(prefix)
    stream.seek(start)
    remaining = stop - start
    while remaining:
        block = stream.read(min(1024 * 1024, remaining))
        if not block:
            return False
        source_hash.update(block)
        remaining -= len(block)
    target_hash = hashlib.sha256()
    with path.open("rb") as candidate:
        for block in iter(lambda: candidate.read(1024 * 1024), b""):
            target_hash.update(block)
    return source_hash.digest() == target_hash.digest()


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
    build_paths = set()
    rewrite_paths = set()
    with source.open("rb") as stream:
        for index, (start, stop, _round_map, join_response) in enumerate(segments, start=1):
            stamp = timestamp_name(round_stamp(stream, start, stop))
            if not stamp:
                raise ValueError(f"Could not determine a round start time for round {index}.")
            out_path = source.with_name(stamp)
            is_entire_source = start == 0 and stop == snapshot_size and len(segments) == 1
            if out_path == source and keep_source and is_entire_source:
                out_paths.append(out_path)
                build_paths.add(out_path)
                continue
            if out_path == source:
                out_path = source.with_name(f"{Path(stamp).stem}-round-{index:02d}.jsonl")
            suffix = 1
            while out_path.exists() and out_path != source:
                if same_range(stream, start, stop, out_path, join_response or b""):
                    break
                if join_response and same_range(stream, start, stop, out_path):
                    rewrite_paths.add(out_path)
                    break
                suffix += 1
                out_path = out_path.with_name(f"{Path(stamp).stem}-round-{index:02d}-{suffix}.jsonl")
            out_paths.append(out_path)
            if not out_path.exists() or out_path in rewrite_paths:
                build_paths.add(out_path)
    if not keep_source:
        archive_dir.mkdir(parents=True, exist_ok=True)
    archived_log = archive_dir / source.name
    pcap = source.with_suffix(".pcap")
    archived_pcap = archive_dir / pcap.name
    if not keep_source and (archived_log.exists() or (pcap.exists() and archived_pcap.exists())):
        raise FileExistsError("An archived session file already exists; refusing to overwrite it.")

    staged = []
    try:
        with source.open("rb") as stream:
            for index, (start, stop, _round_map, join_response) in enumerate(segments):
                out_path = out_paths[index]
                if out_path == source or (out_path.exists() and out_path not in rewrite_paths):
                    continue
                stream.seek(start)
                stream.seek(start)
                temp_path = out_path.with_name(f".{out_path.name}.tmp")
                with temp_path.open("wb") as output:
                    if join_response:
                        output.write(join_response)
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

        if not keep_source:
            source.replace(archived_log)
            if pcap.exists():
                pcap.replace(archived_pcap)
        return [out_path for out_path in out_paths if out_path in build_paths]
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
        print(f"LOGGER_STATUS: Watching capture for a completed match · {args.jsonl.name}", flush=True)
        cursor = 0
        pending = b""
        last_end_packet_at = None
        last_disconnect_at = None
        new_match_detected_at = None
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
                                if row.get("direction") == "server>client" and row.get("message") in ROUND_START_MESSAGES:
                                    if last_end_packet_at is not None:
                                        new_match_detected_at = row.get("time")
                                if row.get("message") in DISCONNECT_MESSAGES:
                                    last_disconnect_at = time.monotonic()
                # The server may send no more world updates after the post-round
                # summary. Publish after its packet burst settles so an idle lobby
                # does not leave the latest completed round invisible until another round starts.
                summary_quiet = last_end_packet_at is not None and time.monotonic() - last_end_packet_at >= report_quiet_seconds
                disconnected = last_disconnect_at is not None and time.monotonic() - last_disconnect_at >= 1
                new_match = new_match_detected_at is not None
                finalize = summary_quiet or disconnected or new_match
                parts = split_session(args.jsonl, archive_dir, keep_source=True, finalize_pending=finalize) if finalize else []
                if summary_quiet or new_match:
                    last_end_packet_at = None
                if disconnected:
                    last_disconnect_at = None
                if parts:
                    if new_match:
                        print(f"LOGGER_STATUS: New match detected · {new_match_detected_at} · previous match complete; processing its replay now", flush=True)
                    elif disconnected:
                        print("LOGGER_STATUS: Client disconnected · played match complete; processing its replay now", flush=True)
                    else:
                        print("LOGGER_STATUS: Match complete · server results received; processing replay now", flush=True)
                    reason = "client disconnected after playing" if disconnected else "new match detected" if new_match else "round end confirmed by server"
                    print(f"Ready to build {len(parts)} completed round log(s):", flush=True)
                    for part in parts:
                        print(f"  {part}", flush=True)
                    if args.build_script:
                        print(f"LOGGER_STATUS: Processing replay · {parts[0].name} · {reason}", flush=True)
                        command = ["node", str(args.build_script.resolve()), *(str(part.resolve()) for part in parts)]
                        if args.prerender:
                            command.append("--prerender")
                        result = subprocess.run(command, check=False)
                        if result.returncode:
                            print(f"LOGGER_STATUS: Replay processing failed · exit {result.returncode} · {parts[0].name}", flush=True)
                            continue
                        apply_storage_limits(protected=(args.jsonl, args.jsonl.with_suffix(".pcap")))
                        print(f"LOGGER_STATUS: Replay processing complete · {len(parts)} replay(s) ready", flush=True)
                    else:
                        print(f"LOGGER_STATUS: Replay logs split · {len(parts)} completed match(es) ready to build", flush=True)
                    new_match_detected_at = None
                elif summary_quiet:
                    print("LOGGER_STATUS: Match end confirmed by server · checking for a complete played round", flush=True)
                elif new_match:
                    print(f"LOGGER_STATUS: New match detected · {new_match_detected_at} · previous match had no complete played replay to build", flush=True)
                    new_match_detected_at = None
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
    print(f"Ready to build {len(parts)} round log(s):")
    for part in parts:
        print(f"  {part}")
    if args.build_script:
        command = ["node", str(args.build_script.resolve()), *(str(part.resolve()) for part in parts)]
        if args.prerender:
            command.append("--prerender")
        subprocess.run(command, check=True)
        apply_storage_limits(
            protected=(args.jsonl, args.jsonl.with_suffix(".pcap")) if args.snapshot else None
        )
    if args.snapshot:
        print("Kept the session files in place for ongoing capture.")
    else:
        print(f"Original session moved to {archive_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
