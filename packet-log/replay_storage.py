#!/usr/bin/env python3
"""Configure and enforce local replay retention limits."""

import argparse
import json
import shutil
import sys
from pathlib import Path

from terminal_keys import ToolCancelled, input_or_cancel


ROOT = Path(__file__).resolve().parents[1]
CAPTURES = ROOT / "packet-log" / "captures"
SETTINGS = ROOT / "packet-log" / "settings.local.json"
DEFAULTS = {"rawReplayRetention": 3, "artifactRetention": 10, "maxReplayStorageGb": 15}
MIN_MAX_GB = 1
GB = 1_000_000_000
REFERENCE_RAW_RANGE = (311_000_000, 2_029_105_528)
REFERENCE_ARTIFACT_RANGE = (119_352_225, 594_576_594)


def load_settings():
    try:
        data = json.loads(SETTINGS.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        data = {}
    return {**data, **{key: data.get(key, value) for key, value in DEFAULTS.items()}}


def save_settings(settings):
    SETTINGS.parent.mkdir(parents=True, exist_ok=True)
    SETTINGS.write_text(json.dumps(settings, indent=2) + "\n", encoding="utf-8")


def directory_size(path):
    total = 0
    if not path.exists():
        return total
    for child in path.rglob("*"):
        try:
            if child.is_file():
                total += child.stat().st_size
        except OSError:
            pass
    return total


def replay_id(path):
    name = path.name
    return name.removesuffix(".replay").removesuffix(".jsonl")


def item_sort_key(path):
    # Replay IDs are UTC timestamps, so lexical order is chronological.
    return replay_id(path)


def entries(captures=CAPTURES, protected=()):
    protected = {Path(path).resolve() for path in protected}
    # Session JSONL files have a same-named PCAP. Split round logs do not.
    raw = sorted(
        (path for path in captures.glob("gruntz-*.jsonl")
         if path.resolve() not in protected and not path.with_suffix(".pcap").exists()),
        key=item_sort_key,
    )
    artifacts = sorted(captures.glob("gruntz-*.replay"), key=item_sort_key)
    return raw, artifacts


def storage_summary(captures=CAPTURES, protected=()):
    raw, artifacts = entries(captures, protected)
    total = sum(path.stat().st_size for path in raw if path.is_file()) + sum(
        directory_size(path) for path in artifacts
    )
    sessions = captures / "sessions"
    if sessions.is_dir():
        total += sum(path.stat().st_size for path in sessions.iterdir() if path.is_file())
    for path in captures.glob("gruntz-*.pcap"):
        total += path.stat().st_size
        session_jsonl = path.with_suffix(".jsonl")
        if session_jsonl.is_file():
            total += session_jsonl.stat().st_size
    return len(raw), len(artifacts), total


def prune(captures=CAPTURES, settings=None, quiet=False, protected=()):
    settings = settings or load_settings()
    try:
        active = json.loads((captures / ".active-capture.json").read_text(encoding="utf-8"))
        protected = (*protected, *active.get("paths", []))
    except (OSError, json.JSONDecodeError, TypeError):
        pass
    raw_limit = max(0, int(settings["rawReplayRetention"]))
    artifact_limit = max(0, int(settings["artifactRetention"]))
    max_bytes = max(MIN_MAX_GB, int(settings["maxReplayStorageGb"])) * GB
    raw, artifacts = entries(captures, protected)
    removed = []

    def remove(path, reason):
        try:
            if path.is_dir():
                shutil.rmtree(path)
            else:
                path.unlink()
            removed.append((path.name, reason))
            if not quiet:
                print(f"Removed {path.name} ({reason}).")
        except OSError as error:
            if not quiet:
                print(f"Could not remove {path}: {error}", file=sys.stderr)

    for path in raw[:-raw_limit] if raw_limit else raw:
        remove(path, f"raw replay limit ({raw_limit})")
    for path in artifacts[:-artifact_limit] if artifact_limit else artifacts:
        remove(path, f"artifact limit ({artifact_limit})")

    current = storage_summary(captures, protected)[2]
    if not quiet:
        print(f"Replay storage: {current / GB:.2f} GB / {max_bytes / GB:.0f} GB cap.")
    # A cap breach drops the oldest replay's raw and artifact together, then
    # continues until the tracked replay data fits.
    while current > max_bytes:
        raw, artifacts = entries(captures, protected)
        candidates = {}
        for path in (*raw, *artifacts):
            rid = replay_id(path)
            candidates.setdefault(rid, set()).update((captures / f"{rid}.jsonl", captures / f"{rid}.replay"))
        sessions = captures / "sessions"
        if sessions.is_dir():
            for path in sessions.iterdir():
                if path.is_file():
                    sid = path.stem
                    candidates.setdefault(sid, set()).update((sessions / f"{sid}.jsonl", sessions / f"{sid}.pcap"))
        protected_resolved = {Path(item).resolve() for item in protected}
        for path in captures.glob("gruntz-*.pcap"):
            if path.resolve() not in protected_resolved:
                sid = path.stem
                candidates.setdefault(sid, set()).update((captures / f"{sid}.jsonl", captures / f"{sid}.pcap"))
        if not candidates:
            break
        oldest = sorted(candidates)[0]
        paths_to_remove = candidates[oldest]
        for path in paths_to_remove:
            if path.exists():
                remove(path, f"disk cap ({max_bytes / GB:.0f} GB)")
        current = storage_summary(captures, protected)[2]
    if current > max_bytes and not quiet:
        print("The remaining overage is in protected active capture data; it was left intact.", file=sys.stderr)
    return removed, current


def ask_integer(label, current, minimum=0, maximum=10000):
    while True:
        answer = input_or_cancel(f"{label} [{current}]: ")
        if not answer:
            return current
        try:
            value = int(answer)
        except ValueError:
            value = -1
        if minimum <= value <= maximum:
            return value
        print(f"Enter a whole number from {minimum} to {maximum}.")


def options_menu():
    settings = load_settings()
    raw, artifacts = entries()
    # Ignore empty/truncated outputs when estimating the size of a complete round.
    raw_sizes = [path.stat().st_size for path in raw if path.is_file() and path.stat().st_size >= 1_000_000]
    artifact_sizes = [size for path in artifacts if (size := directory_size(path)) >= 1_000_000]
    print("\nREPLAY STORAGE OPTIONS")
    print("Reference sizes measured from the maintainer's local replay files:")
    print("  Raw round logs: about 311 MB–2.03 GB each.")
    print("  Complete replay artifacts: about 119–595 MB each, including MP4s.")
    print("Your current complete files:")
    if raw_sizes:
        print(f"  Raw round logs: {min(raw_sizes) / 1e6:.0f}–{max(raw_sizes) / 1e6:.0f} MB each ({len(raw_sizes)} samples)")
    else:
        print("  Raw round logs: no local samples")
    if artifact_sizes:
        print(f"  Replay artifacts: {min(artifact_sizes) / 1e6:.0f}–{max(artifact_sizes) / 1e6:.0f} MB each ({len(artifact_sizes)} samples)")
    else:
        print("  Replay artifacts: no local samples")
    settings["rawReplayRetention"] = ask_integer(
        "Number of raw round replays to retain (0 disables raw retention)", settings["rawReplayRetention"]
    )
    settings["artifactRetention"] = ask_integer(
        "Number of replay artifacts to retain (0 disables artifact retention)", settings["artifactRetention"]
    )
    estimate_min = (
        settings["rawReplayRetention"] * REFERENCE_RAW_RANGE[0]
        + settings["artifactRetention"] * REFERENCE_ARTIFACT_RANGE[0]
    ) / GB
    estimate_max = (
        settings["rawReplayRetention"] * REFERENCE_RAW_RANGE[1]
        + settings["artifactRetention"] * REFERENCE_ARTIFACT_RANGE[1]
    ) / GB
    print(f"  Your selection estimate: about {estimate_min:.1f}–{estimate_max:.1f} GB.")
    print(f"  Required minimum for max size on disk: {MIN_MAX_GB} GB.")
    settings["maxReplayStorageGb"] = ask_integer(
        "Maximum replay storage in GB", settings["maxReplayStorageGb"], MIN_MAX_GB
    )
    save_settings(settings)
    print("Settings saved.")
    prune(settings=settings)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="enforce saved retention limits")
    parser.add_argument("--protect", type=Path, action="append", default=[], help="active capture file to leave in place")
    args = parser.parse_args()
    if args.apply:
        prune(protected=args.protect)
        return 0
    try:
        options_menu()
        return 0
    except ToolCancelled:
        print("\nStorage settings cancelled; existing settings were kept.")
        return 130


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (EOFError, KeyboardInterrupt):
        print("\nStorage settings cancelled.")
        raise SystemExit(130)
