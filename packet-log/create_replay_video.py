#!/usr/bin/env python3
"""Interactively render a replay video, optionally split into Discord-sized clips."""

import argparse
import json
import math
import os
import re
import signal
import subprocess
import sys
import time
from datetime import datetime
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
CAPTURES_DIR = ROOT / "packet-log" / "captures"
RENDERER = ROOT / "scripts" / "prerender-replay.mjs"
DEFAULT_OUTPUT_DIR = ROOT / "videos"
DISCORD_CLIP_SECONDS = 45


def format_time(seconds):
    seconds = max(0, int(seconds))
    hours, remainder = divmod(seconds, 3600)
    minutes, seconds = divmod(remainder, 60)
    return f"{hours}:{minutes:02d}:{seconds:02d}" if hours else f"{minutes}:{seconds:02d}"


def parse_time(value):
    parts = value.strip().split(":")
    if len(parts) not in (2, 3) or not all(part.isdigit() for part in parts):
        raise ValueError("Use MM:SS or HH:MM:SS.")
    numbers = [int(part) for part in parts]
    if len(numbers) == 2:
        minutes, seconds = numbers
        if seconds >= 60:
            raise ValueError("Seconds must be between 00 and 59.")
        return minutes * 60 + seconds
    hours, minutes, seconds = numbers
    if minutes >= 60 or seconds >= 60:
        raise ValueError("Minutes and seconds must be between 00 and 59.")
    return hours * 3600 + minutes * 60 + seconds


def load_replays(captures_dir):
    replays = []
    for replay_dir in captures_dir.glob("gruntz-*.replay"):
        try:
            metadata = json.loads((replay_dir / "meta.json").read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        duration = max(0, int(metadata.get("durationMs") or 0))
        if duration < 1000:
            continue
        replays.append({
            "id": replay_dir.name.removesuffix(".replay"),
            "map": metadata.get("mapName") or metadata.get("mapId") or "Unknown map",
            "mode": metadata.get("modeName") or "Unknown mode",
            "start": metadata.get("start") or "",
            "duration": duration,
        })
    return sorted(replays, key=lambda replay: (replay["start"], replay["id"]))


def ask_choice(prompt, choices):
    while True:
        answer = input(prompt).strip().lower()
        if answer in choices:
            return answer
        print(f"Choose one of: {', '.join(choices)}.")


def ask_replay(replays):
    print("Saved replays:")
    for index, replay in enumerate(replays, 1):
        print(f"  {index}. {replay['id']} · {replay['mode']} · {replay['map']} · {format_time(replay['duration'] / 1000)}")
    while True:
        answer = input("Replay number: ").strip()
        if answer.isdigit() and 1 <= int(answer) <= len(replays):
            return replays[int(answer) - 1]
        print(f"Enter a number from 1 to {len(replays)}.")


def ask_floor():
    while True:
        answer = input("Floors to include (all or 1-4): ").strip().lower()
        if answer == "all":
            return None
        match = re.fullmatch(r"(?:floor\s*)?([1-4])", answer)
        if match:
            return int(match.group(1))
        print("Enter 'all' or one floor number from 1 to 4.")


def ask_timespan(duration_seconds):
    while True:
        answer = input("Timespan (all or START-END, e.g. 43:45-47:45): ").strip().lower()
        if answer == "all":
            return 0, duration_seconds
        pieces = answer.split("-")
        if len(pieces) != 2:
            print("Enter 'all' or a start and end time separated by a hyphen.")
            continue
        try:
            start, end = (parse_time(piece) for piece in pieces)
        except ValueError as error:
            print(error)
            continue
        if start >= end:
            print("The end time must be later than the start time.")
        elif end > duration_seconds:
            print(f"This replay ends at {format_time(duration_seconds)}.")
        else:
            return start, end


def ask_zoom():
    while True:
        answer = input("Zoom (max, fit map, or number of tiles high): ").strip().lower()
        if answer in {"max", "m", "maximum"}:
            return "max", None
        if answer in {"fit", "fit map", "map", "f"}:
            return "fit", None
        if re.fullmatch(r"\d+(?:\.\d+)?", answer):
            tiles_high = float(answer)
            if tiles_high >= 1:
                return "tiles", tiles_high
        print("Enter 'max', 'fit map', or a tile count of 1 or more (for example, 24).")


def ask_camera():
    while True:
        answer = input("Camera (F = follow player, C = fixed position center): ").strip().lower()
        if answer in {"follow", "follow player", "player", "f"}:
            return "follow", None
        if answer in {"fixed", "fixed position", "fixed center", "fixed position center", "center", "c"}:
            while True:
                coordinates = input("Fixed center tile (X,Y): ").strip()
                match = re.fullmatch(r"\s*(-?\d+)\s*[, ]\s*(-?\d+)\s*", coordinates)
                if match:
                    return "fixed", (int(match.group(1)), int(match.group(2)))
                print("Enter the map tile as X,Y (for example, 150,72).")
        print("Enter F to follow the player or C to use a fixed position center.")


def unique_request_dir(path):
    if not path.exists():
        return path
    index = 2
    while True:
        candidate = path.with_name(f"{path.name}-{index}")
        if not candidate.exists():
            return candidate
        index += 1


def slug(value):
    cleaned = re.sub(r"[^A-Za-z0-9]+", "-", value).strip("-")
    return cleaned or "unknown"


def replay_server_ready(base_url):
    health_url = urllib.parse.urljoin(base_url.rstrip("/") + "/", "api/health.json")
    try:
        with urllib.request.urlopen(health_url, timeout=1) as response:
            return 200 <= response.status < 300
    except (OSError, urllib.error.URLError, ValueError):
        return False


def start_replay_server(base_url):
    parsed = urllib.parse.urlparse(base_url)
    if parsed.hostname not in {"127.0.0.1", "localhost", "::1"} or parsed.port != 5174:
        raise RuntimeError(f"Could not connect to the replay server at {base_url}.")
    print("Starting the local replay server for video rendering…", flush=True)
    environment = os.environ.copy()
    environment["GRUNTZ_REPLAY_ONLY"] = "1"
    environment["PORT"] = "5174"
    if os.name == "nt":
        command = ["cmd", "/d", "/c", "npm run dev -- --host 127.0.0.1 --port 5174 --strictPort"]
        process = subprocess.Popen(
            command, cwd=ROOT, env=environment, creationflags=subprocess.CREATE_NEW_PROCESS_GROUP,
        )
    else:
        command = ["npm", "run", "dev", "--", "--host", "127.0.0.1", "--port", "5174", "--strictPort"]
        process = subprocess.Popen(
            command, cwd=ROOT, env=environment, start_new_session=True,
        )
    for _attempt in range(300):
        if replay_server_ready(base_url):
            print("Replay server is ready.", flush=True)
            return process
        if process.poll() is not None:
            stop_replay_server(process)
            raise RuntimeError("Could not start the local replay server. Check that Node.js/npm are installed and port 5174 is free.")
        time.sleep(0.1)
    stop_replay_server(process)
    raise RuntimeError("The local replay server did not become ready on port 5174 within 30 seconds.")


def stop_replay_server(process):
    if process is None or process.poll() is not None:
        return
    try:
        if os.name == "nt":
            subprocess.run(
                ["taskkill", "/PID", str(process.pid), "/T", "/F"],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False,
            )
        else:
            os.killpg(process.pid, signal.SIGTERM)
    except OSError:
        process.terminate()
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        if os.name == "nt":
            process.kill()
        else:
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except OSError:
                process.kill()
        process.wait()


def render_jobs(replay, floor, start, end, discord, zoom, tiles_high, camera, center, output_dir, dry_run, base_url):
    replay_name = f"{slug(replay['map'])}_{slug(replay['mode'])}_{replay['id']}"
    floor_label = "all-floors" if floor is None else f"floor-{floor}"
    zoom_label = "max" if zoom == "max" else "fit-map" if zoom == "fit" else f"{tiles_high:g}-tiles-high"
    camera_label = "follow-player" if camera == "follow" else f"fixed-{center[0]}-{center[1]}"
    split_label = "discord-45s" if discord else "single-video"
    request_label = slug(
        f"{floor_label}_{format_time(start)}-{format_time(end)}_{zoom_label}_{camera_label}_{split_label}_"
        f"{datetime.now().strftime('%Y%m%d-%H%M%S-%f')}"
    )
    replay_dir = output_dir / replay_name
    request_dir = unique_request_dir(replay_dir / request_label)
    total = end - start
    clip_count = math.ceil(total / DISCORD_CLIP_SECONDS) if discord else 1
    jobs = []

    for index in range(clip_count):
        clip_start = start + index * DISCORD_CLIP_SECONDS if discord else start
        clip_end = min(end, clip_start + DISCORD_CLIP_SECONDS) if discord else end
        filename = (
            f"{slug(replay['map'])}_{slug(replay['mode'])}_{floor_label}_"
            f"{clip_start:06d}-{clip_end:06d}.mp4"
        )
        output = request_dir / filename
        command = [
            "node", str(RENDERER), replay["id"],
            f"--base-url={base_url}",
            f"--start-seconds={clip_start}",
            f"--end-seconds={clip_end}",
            f"--output={output}",
            f"--zoom={zoom}",
            f"--camera={camera}",
        ]
        if tiles_high is not None:
            command.append(f"--tiles-high={tiles_high:g}")
        if center is not None:
            command.append(f"--center={center[0]},{center[1]}")
        if floor is not None:
            command.append(f"--floor={floor}")
        jobs.append((command, output, clip_start, clip_end))

    print(f"Output folder: {request_dir}")
    zoom_display = "maximum" if zoom == "max" else "fit map" if zoom == "fit" else f"{tiles_high:g} tiles high"
    camera_display = "following the player" if camera == "follow" else f"fixed at tile {center[0]},{center[1]}"
    print(f"Zoom: {zoom_display} · Camera: {camera_display}")
    print(f"Planned video file(s): {len(jobs)}")
    for _command, output, clip_start, clip_end in jobs:
        print(f"  {output.name} · {format_time(clip_start)}–{format_time(clip_end)}")
    if dry_run:
        return 0

    server_process = None
    try:
        if not replay_server_ready(base_url):
            server_process = start_replay_server(base_url)
        request_dir.mkdir(parents=True, exist_ok=True)
        for command, _output, clip_start, clip_end in jobs:
            print(f"\nRendering {format_time(clip_start)}–{format_time(clip_end)}…", flush=True)
            result = subprocess.run(command, cwd=ROOT, check=False)
            if result.returncode:
                print(f"Renderer exited with status {result.returncode}.", file=sys.stderr)
                return result.returncode
        print(f"\nFinished {len(jobs)} video file(s) in {request_dir}.")
        return 0
    finally:
        stop_replay_server(server_process)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT_DIR, help="where rendered MP4 files are saved")
    parser.add_argument("--base-url", default="http://127.0.0.1:5174", help="running local replay server")
    parser.add_argument("--dry-run", action="store_true", help="show the render plan without starting Chrome or the encoder")
    parser.add_argument("--pause-on-exit", action="store_true", help="wait for Enter before closing the terminal")
    args = parser.parse_args()

    try:
        replays = load_replays(CAPTURES_DIR)
        if not replays:
            print(f"No replay metadata found in {CAPTURES_DIR}.", file=sys.stderr)
            return 1

        replay = ask_replay(replays)
        floor = ask_floor()
        duration_seconds = math.ceil(replay["duration"] / 1000)
        start, end = ask_timespan(duration_seconds)
        zoom, tiles_high = ask_zoom()
        camera, center = ask_camera()
        discord = ask_choice("Split for Discord into clips up to 45 seconds? (y/n): ", {"y", "n"}) == "y"
        return render_jobs(
            replay, floor, start, end, discord, zoom, tiles_high, camera, center,
            args.output_dir.resolve(), args.dry_run, args.base_url,
        )
    except (OSError, RuntimeError, ValueError) as error:
        print(f"Video creation failed: {error}", file=sys.stderr)
        return 1
    finally:
        if args.pause_on_exit and sys.stdin.isatty():
            try:
                input("\nPress Enter to close this window.")
            except EOFError:
                pass


if __name__ == "__main__":
    raise SystemExit(main())
