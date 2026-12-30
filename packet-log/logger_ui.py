#!/usr/bin/env python3
"""Compact live status display for capture.sh."""

import argparse
import atexit
import base64
import json
import os
import signal
import struct
import sys
import time
from collections import deque
from datetime import datetime
from pathlib import Path

from terminal_keys import TerminalKeys, is_exit_key


MAP_NAMES = {
    "BR135": "Khe Suong",
    "LV376": "Charon's Crucible",
    "LV759": "Hybrisa Prospera",
    "LV976": "Sorokyne Strata",
}
MODE_NAMES = ["Extended", "Zombie Survival", "Xeno Survival", "Anomaly", "Incursion"]
PHASE_NAMES = ["Lobby", "Preparation", "Wave Assault", "Extraction", "End of Round", "Containment"]
ROUND_START_MESSAGES = {"MapAssigned", "SpawnGrant"}
ROUND_END_MESSAGES = {"RoundEndReport", "RoundEndManifest", "RoundEndLastWords", "RoundEndPromotions", "RoundEndAwards", "RoundEndLooks"}
DISCONNECT_MESSAGES = {"RakNetDisconnectionNotification", "RakNetConnectionLost"}


def map_from_payload(row):
    value = row.get("map_id")
    if value:
        return value
    try:
        payload = base64.b64decode(row.get("payload_b64", ""), validate=False).decode("latin1")
    except (ValueError, TypeError):
        return None
    for map_id in MAP_NAMES:
        if map_id in payload:
            return map_id
    return None


def mode_for_definition(value):
    value = str(value or "")
    if "Zombie" in value:
        return 1
    if "Xeno" in value:
        return 2
    if any(name in value for name in ("Anomaly", "Skitter", "Behemoth", "Venator", "Archon")):
        return 3
    if ".East" in value or "PAVN" in value or "Pavn" in value:
        return 4
    return None


def mode_from_payload(row):
    offsets = {"JoinResponse": 18, "MapAssigned": 5}
    length_offset = offsets.get(row.get("message"))
    if length_offset is None:
        return None
    try:
        payload = base64.b64decode(row.get("payload_b64", ""), validate=False)
        if len(payload) < length_offset + 2:
            return None
        map_length = int.from_bytes(payload[length_offset:length_offset + 2], "little")
        mode_offset = length_offset + 2 + map_length + 8
        if len(payload) < mode_offset + 2:
            return None
        mode = int.from_bytes(payload[mode_offset:mode_offset + 2], "little")
        return mode if 0 <= mode < len(MODE_NAMES) else None
    except (ValueError, TypeError):
        return None


class PcapTail:
    def __init__(self, path):
        self.path = path
        self.position = 0
        self.endian = None
        self.fraction_scale = 1_000_000
        self.total = 0
        self.times = deque()

    def update(self, now):
        if not self.path.exists():
            return
        size = self.path.stat().st_size
        if self.position > size:
            self.position = 0
            self.endian = None
        with self.path.open("rb") as stream:
            if self.endian is None:
                if size < 24:
                    return
                header = stream.read(24)
                magic = header[:4]
                formats = {
                    b"\xd4\xc3\xb2\xa1": ("<", 1_000_000),
                    b"\xa1\xb2\xc3\xd4": (">", 1_000_000),
                    b"\x4d\x3c\xb2\xa1": ("<", 1_000_000_000),
                    b"\xa1\xb2\x3c\x4d": (">", 1_000_000_000),
                }
                if magic not in formats:
                    return
                self.endian, self.fraction_scale = formats[magic]
                self.position = 24
            stream.seek(self.position)
            while stream.tell() + 16 <= size:
                header = stream.read(16)
                if len(header) != 16:
                    break
                seconds, fraction, included, _original = struct.unpack(self.endian + "IIII", header)
                if stream.tell() + included > size:
                    stream.seek(-16, os.SEEK_CUR)
                    break
                stream.seek(included, os.SEEK_CUR)
                stamp = seconds + fraction / self.fraction_scale
                self.times.append(stamp)
                self.total += 1
            self.position = stream.tell()
        while self.times and self.times[0] < now - 60:
            self.times.popleft()

    def recent(self, seconds=10, now=None):
        now = time.time() if now is None else now
        return sum(stamp >= now - seconds for stamp in self.times)


def read_watch_status(path):
    if not path.exists():
        return "Waiting for replay splitter"
    try:
        lines = path.read_text(errors="replace").splitlines()
    except OSError:
        return "Waiting for replay splitter"
    for index in range(len(lines) - 1, -1, -1):
        line = lines[index]
        if line.startswith("LOGGER_STATUS:"):
            status = line.removeprefix("LOGGER_STATUS:").strip()
            if "failed" in status.lower():
                reason = next((candidate.strip() for candidate in reversed(lines[:index])
                               if candidate.strip().startswith(("Error:", "Could not ", "TypeError:", "RangeError:"))), None)
                if reason:
                    status = f"{status} · {reason}"
            return status[-110:]
    for line in reversed(lines):
        if line.strip():
            return line.strip()[-110:]
    return "Waiting for replay splitter"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("jsonl", type=Path)
    parser.add_argument("pcap", type=Path)
    parser.add_argument("captures", type=Path)
    parser.add_argument("watch_log", type=Path)
    parser.add_argument("--stop-file", type=Path)
    args = parser.parse_args()
    keys = TerminalKeys()
    keys.__enter__()
    atexit.register(keys.__exit__, None, None, None)

    start_time = time.time()
    initial_replays = {path.name for path in args.captures.glob("*.replay")}
    reader = PcapTail(args.pcap)
    json_offset = 0
    pending = b""
    message_total = 0
    current_map = None
    current_mode = None
    current_phase = None
    round_started = None
    server_round_time = None
    last_boundary = "Waiting for round start"
    last_round_name = "—"
    mode_scores = [0] * len(MODE_NAMES)
    baseline_rounds = None
    tick_now = time.time
    while True:
        now = tick_now()
        try:
            size = args.jsonl.stat().st_size
            if size < json_offset:
                json_offset = 0
                pending = b""
            if size > json_offset:
                with args.jsonl.open("rb") as stream:
                    stream.seek(json_offset)
                    chunk = stream.read(size - json_offset)
                json_offset += len(chunk)
                pending += chunk
                lines = pending.split(b"\n")
                pending = lines.pop()
                for line in lines:
                    try:
                        row = json.loads(line)
                    except (json.JSONDecodeError, UnicodeDecodeError):
                        continue
                    message = row.get("message")
                    direction = row.get("direction")
                    message_total += 1
                    if direction == "server>client":
                        detected_map = map_from_payload(row)
                        if detected_map:
                            current_map = detected_map
                        network_mode = mode_from_payload(row)
                        if network_mode is not None:
                            current_mode = network_mode
                        if message in ROUND_START_MESSAGES:
                            round_started = row.get("time") or round_started
                            current_phase = "Lobby"
                            last_round_name = round_started or "—"
                            last_boundary = f"New round start · {last_round_name}"
                        if message in ROUND_END_MESSAGES:
                            last_boundary = f"Match complete · server sent {message}"
                        if message in DISCONNECT_MESSAGES:
                            last_boundary = "Client disconnected · finalizing played match"
                        for chunk_row in row.get("chunks", []):
                            for event in chunk_row.get("events", []):
                                event_name = event.get("event")
                                if event_name == "RoundPhase":
                                    phase = event.get("phase")
                                    if isinstance(phase, int) and 0 <= phase < len(PHASE_NAMES):
                                        current_phase = PHASE_NAMES[phase]
                                    if event.get("server_time_s") is not None:
                                        server_round_time = event.get("server_time_s")
                                for field in ("entity_name", "definition_name", "entity_definition_name"):
                                    mode = mode_for_definition(event.get(field))
                                    if mode is not None:
                                        mode_scores[mode] += 1
                        for entity in row.get("entities", []):
                            mode = mode_for_definition(entity.get("entity_name") or entity.get("definition_name"))
                            if mode is not None:
                                mode_scores[mode] += 1
        except (OSError, ValueError):
            pass

        reader.update(now)
        replay_names = {path.name for path in args.captures.glob("*.replay")}
        new_replays = replay_names - initial_replays
        status = read_watch_status(args.watch_log)
        mode_value = current_mode
        if mode_value is None and max(mode_scores, default=0):
            mode_value = max(range(len(mode_scores)), key=mode_scores.__getitem__)
        mode_label = MODE_NAMES[mode_value] if mode_value is not None else "Detecting from world units"
        map_label = f"{current_map} · {MAP_NAMES.get(current_map, 'Unknown map')}" if current_map else "Waiting for assignment"
        if server_round_time is not None:
            round_clock = f"{int(server_round_time) // 60:02d}:{int(server_round_time) % 60:02d}"
        elif round_started:
            try:
                elapsed = max(0, int(now - datetime.fromisoformat(round_started.replace("Z", "+00:00")).timestamp()))
                round_clock = f"{elapsed // 60:02d}:{elapsed % 60:02d} · local estimate"
            except ValueError:
                round_clock = "—"
        else:
            round_clock = "—"
        lines = [
            "GRUNTZ PACKET LOGGER · LIVE STATUS",
            f"UDP packets · last 10 s: {reader.recent(10, now):>5}   total: {reader.total:>10}",
            f"Decoded log records: {message_total:>10}   session: {int(now - start_time) // 60:02d}:{int(now - start_time) % 60:02d}",
            f"Map: {map_label}",
            f"Mode: {mode_label}",
            f"Phase: {current_phase or 'Waiting for phase'}   round clock: {round_clock}",
            f"Replay artifacts created this session: {len(new_replays)}",
            f"Latest replay: {max(new_replays, default='—')}",
            f"Round boundary: {last_boundary}",
            f"Replay processing: {status}",
            "Q or Escape stops capture and finalizes completed rounds.",
        ]
        if sys.stdout.isatty():
            if os.name == "nt":
                os.system("cls")
            else:
                sys.stdout.write("\033[?25l\033[2J\033[H")
            sys.stdout.write("\n".join(lines) + "\n")
            sys.stdout.flush()
        else:
            print(" | ".join(lines[1:]), flush=True)
        if is_exit_key(keys.read()):
            if os.name == "nt":
                if args.stop_file:
                    args.stop_file.parent.mkdir(parents=True, exist_ok=True)
                    args.stop_file.touch()
                print("\nStopping capture and finalizing completed replays…", flush=True)
                return
            print("\nStopping capture and finalizing completed replays…", flush=True)
            os.killpg(os.getpgrp(), signal.SIGINT)
        time.sleep(1)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        if sys.stdout.isatty():
            if os.name != "nt":
                sys.stdout.write("\033[?25h\033[0m\n")
                sys.stdout.flush()
