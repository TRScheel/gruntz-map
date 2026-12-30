#!/usr/bin/env python3
"""Rebuild saved replay artifacts from their retained round JSONL captures."""

import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from terminal_keys import run_until_exit_key


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_CAPTURES = ROOT / "packet-log" / "captures"
DEFAULT_BUILDER = ROOT / "scripts" / "build-replay.mjs"
STORAGE_SCRIPT = ROOT / "packet-log" / "replay_storage.py"


def discover_replays(captures_dir, requested_ids=None):
    entries = []
    skipped = []
    requested = set(requested_ids or [])
    found_ids = set()

    for replay_dir in sorted(captures_dir.glob("gruntz-*.replay")):
        replay_id = replay_dir.name.removesuffix(".replay")
        if requested and replay_id not in requested:
            continue
        found_ids.add(replay_id)
        metadata_path = replay_dir / "meta.json"
        try:
            metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as error:
            skipped.append((replay_id, f"cannot read metadata: {error}"))
            continue

        source_names = metadata.get("sources") or [metadata.get("source") or f"{replay_id}.jsonl"]
        if any(Path(source_name).name != source_name for source_name in source_names):
            skipped.append((replay_id, "metadata source is not a filename"))
            continue
        sources = []
        missing = []
        for source_name in source_names:
            source = next((candidate for candidate in (
                captures_dir / source_name,
                captures_dir / "sessions" / source_name,
            ) if candidate.is_file()), None)
            if source is None:
                missing.append(source_name)
            else:
                sources.append(source)
        if missing:
            skipped.append((replay_id, f"raw JSONL not found ({', '.join(missing)})"))
            continue
        entries.append((replay_id, replay_dir, sources))

    for replay_id in sorted(requested - found_ids):
        skipped.append((replay_id, "no matching .replay artifact directory"))
    return entries, skipped


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("replay_ids", nargs="*", help="optional replay IDs; by default rebuild every replay with a retained raw JSONL")
    parser.add_argument("--builder", type=Path, default=DEFAULT_BUILDER, help="scripts/build-replay.mjs path")
    parser.add_argument("--node", default="node", help="Node.js executable")
    parser.add_argument("--prerender", action="store_true", help="also regenerate each replay's four-floor MP4 (requires localhost:5174, Chrome/Chromium, and FFmpeg)")
    parser.add_argument("--dry-run", action="store_true", help="show the captures that would be rebuilt")
    args = parser.parse_args()

    captures_dir = DEFAULT_CAPTURES.resolve()
    builder = args.builder.resolve()
    if not captures_dir.is_dir():
        parser.error(f"capture directory does not exist: {captures_dir}")
    if not builder.is_file():
        parser.error(f"replay builder does not exist: {builder}")

    if args.dry_run:
        print("Dry run: saved retention limits will not be changed.")
    else:
        print("Applying saved replay retention limits before rebuilding…", flush=True)
        retention = subprocess.run([sys.executable, str(STORAGE_SCRIPT), "--apply"], cwd=ROOT, check=False)
        if retention.returncode:
            print(f"Could not apply replay retention limits (exit {retention.returncode}); no replays were rebuilt.", file=sys.stderr)
            return retention.returncode

    entries, skipped = discover_replays(captures_dir, args.replay_ids)
    for replay_id, reason in skipped:
        print(f"Skip {replay_id}: {reason}")
    if not entries:
        print("No saved replays have a matching retained raw JSONL capture.", file=sys.stderr)
        return 1

    print(f"Rebuilding {len(entries)} replay(s):")
    for replay_id, _replay_dir, sources in entries:
        print(f"  {replay_id} <- {', '.join(str(source) for source in sources)}")
    if args.dry_run:
        return 0

    # The builder replaces each artifact directory. Keep any existing MP4 safe
    # when doing a core replay rebuild without asking it to render a new video.
    with tempfile.TemporaryDirectory(prefix="gruntz-reprocess-") as temp_dir:
        saved_videos = {}
        for replay_id, replay_dir, _source in entries:
            video = replay_dir / "video.mp4"
            if video.is_file():
                backup = Path(temp_dir) / f"{replay_id}.mp4"
                shutil.copy2(video, backup)
                saved_videos[replay_id] = backup

        command = [args.node, str(builder)]
        if args.prerender:
            command.append("--prerender")
        command.extend(str(source) for _replay_id, _replay_dir, sources in entries for source in sources)
        try:
            result_code = run_until_exit_key(command, cwd=ROOT)
        except OSError as error:
            print(f"Could not start replay builder: {error}", file=sys.stderr)
            return 1
        finally:
            for replay_id, replay_dir, _source in entries:
                backup = saved_videos.get(replay_id)
                video = replay_dir / "video.mp4"
                if backup and backup.is_file() and not video.exists():
                    shutil.copy2(backup, video)

    if result_code:
        print(f"Replay builder exited with status {result_code}.", file=sys.stderr)
        return result_code
    retention = subprocess.run([sys.executable, str(STORAGE_SCRIPT), "--apply"], cwd=ROOT, check=False)
    if retention.returncode:
        print(f"Replays were rebuilt, but storage cleanup exited with status {retention.returncode}.", file=sys.stderr)
        return retention.returncode
    print(f"Reprocessed {len(entries)} replay(s). Saved retention limits were applied.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
