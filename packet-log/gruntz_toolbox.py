#!/usr/bin/env python3
"""Menu for capture, replay recovery, video rendering, and local viewing."""

import json
import os
import subprocess
import sys
import shutil
from pathlib import Path

from capture_common import DEFAULT_SERVER, resolve_server, server_hostname
from replay_storage import GB, load_settings, storage_summary


ROOT = Path(__file__).resolve().parents[1]
PACKET_LOG = ROOT / "packet-log"
CAPTURE_SCRIPT = PACKET_LOG / "capture.sh"
REPROCESS_SCRIPT = PACKET_LOG / "reprocess_replays.py"
VIDEO_SCRIPT = PACKET_LOG / "create_replay_video.py"
REPLAY_SITE_SCRIPT = PACKET_LOG / "replay_site.py"
STORAGE_SCRIPT = PACKET_LOG / "replay_storage.py"
LOCAL_SETTINGS = PACKET_LOG / "settings.local.json"

try:
    local_settings = json.loads(LOCAL_SETTINGS.read_text(encoding="utf-8"))
    if local_settings.get("gameDirectory"):
        os.environ.setdefault("AHWOO_GAME_DIR", local_settings["gameDirectory"])
except (OSError, json.JSONDecodeError):
    pass


def launch_terminal(label, command, pause_after=False):
    session_command = [
        sys.executable, str(PACKET_LOG / "tool_session.py"),
        *( ["--pause"] if pause_after else []), label, "--", *command,
    ]
    if os.name == "nt":
        try:
            subprocess.Popen(session_command, cwd=ROOT, creationflags=subprocess.CREATE_NEW_CONSOLE)
        except OSError as error:
            print(f"Could not launch {label}: {error}")
            return
        print(f"Opened {label} in a separate console. It can run while you use the other menu options.")
        return

    terminal = shutil.which("x-terminal-emulator")
    terminal_args = ["-e"]
    if not terminal:
        terminal = shutil.which("gnome-terminal")
        terminal_args = ["--"]
    if not terminal:
        terminal = shutil.which("konsole")
        terminal_args = ["-e"]
    if not terminal:
        terminal = shutil.which("xterm")
        terminal_args = ["-e"]
    if not terminal:
        print(f"Could not launch {label}: install a terminal emulator (x-terminal-emulator, GNOME Terminal, Konsole, or xterm) to run tools concurrently.")
        return
    try:
        subprocess.Popen(
            [terminal, *terminal_args, *session_command],
            cwd=ROOT,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
    except OSError as error:
        print(f"Could not launch {label}: {error}")
        return
    print(f"Opened {label} in a separate terminal. It can run while you use the other menu options.")


def start_logger():
    if os.name == "nt":
        launch_terminal("live packet logger", [sys.executable, str(PACKET_LOG / "capture_windows.py")])
        return
    while True:
        server_input = input(f"Game server IP or URL [{DEFAULT_SERVER}]: ").strip() or DEFAULT_SERVER
        try:
            server = resolve_server(server_input)
            hostname = server_hostname(server_input)
            if hostname != server:
                print(f"Resolved {hostname} to {server}.")
            break
        except ValueError as error:
            print(error)

    while True:
        port = input("Server UDP port (leave blank to capture all UDP ports for this IP): ").strip()
        if not port:
            arguments = ["bash", str(CAPTURE_SCRIPT), server]
            break
        if port.isdigit() and 1 <= int(port) <= 65535:
            arguments = ["bash", str(CAPTURE_SCRIPT), server, port]
            break
        print("Enter a UDP port from 1 to 65535, or leave it blank.")
    launch_terminal("live packet logger", arguments)


def print_menu():
    settings = load_settings()
    raw_count, artifact_count, current_bytes = storage_summary()
    print("\nGRUNTZ REPLAY TOOLS")
    print("  CURRENT STORAGE")
    print(f"    Raw replays:   {raw_count} current / {settings['rawReplayRetention']} max")
    print(f"    Artifacts:     {artifact_count} current / {settings['artifactRetention']} max")
    print(f"    Disk usage:    {current_bytes / GB:.2f} GB current / {settings['maxReplayStorageGb']} GB max")
    print("  1. Start live logger")
    print("  2. Rebuild retained replay artifacts")
    print("  3. Create replay videos")
    print("  4. Open replay-only localhost site (port 5174)")
    print("  5. Replay storage options")
    print("  0. Exit")


def main():
    while True:
        print_menu()
        choice = input("Choose an option: ").strip()
        if choice == "0":
            print("Goodbye.")
            return 0
        if choice == "1":
            start_logger()
        elif choice == "2":
            launch_terminal("replay reprocessing", [sys.executable, str(REPROCESS_SCRIPT)], pause_after=True)
        elif choice == "3":
            launch_terminal("replay video creation", [sys.executable, str(VIDEO_SCRIPT)], pause_after=True)
        elif choice == "4":
            launch_terminal("replay-only localhost site", [sys.executable, str(REPLAY_SITE_SCRIPT)])
        elif choice == "5":
            launch_terminal("replay storage options", [sys.executable, str(STORAGE_SCRIPT)], pause_after=True)
        else:
            print("Choose 1, 2, 3, 4, 5, or 0.")


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (EOFError, KeyboardInterrupt):
        print("\nGoodbye.")
