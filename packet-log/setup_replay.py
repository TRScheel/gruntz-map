#!/usr/bin/env python3
"""Prepare the local replay tools: a Python venv, Node packages, and game path."""

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SETTINGS = ROOT / "packet-log" / "settings.local.json"
VENV = ROOT / ".venv"
GAME_CONTENT = Path("Content") / "Core" / "Maps"


def valid_game_directory(value):
    path = Path(value).expanduser()
    return path.resolve() if (path / GAME_CONTENT).is_dir() else None


def ask_game_directory():
    existing = ""
    try:
        existing = json.loads(SETTINGS.read_text(encoding="utf-8")).get("gameDirectory", "")
    except (OSError, json.JSONDecodeError):
        pass
    default = existing or str(Path.home() / "Games" / "Ahwoo" / "Gruntz")
    while True:
        value = input(
            "Gruntz install folder (the folder containing Content/Core/Maps)\n"
            f"Press Enter to use {default}, or paste the folder path: "
        ).strip().strip('"')
        candidate = valid_game_directory(value or default)
        if candidate:
            return candidate
        print("That folder does not contain Content/Core/Maps. Try again, or install/copy your game files first.")


def npm_command():
    if os.name == "nt":
        return ["cmd", "/d", "/c", "npm ci"]
    return ["npm", "ci"]


def main():
    if sys.version_info < (3, 10):
        print("Python 3.10 or newer is required.", file=sys.stderr)
        return 1
    if not shutil.which("node") or not shutil.which("npm"):
        print("Node.js and npm are required. Install the current Node.js LTS release, then run setup again.", file=sys.stderr)
        return 1

    game_directory = ask_game_directory()
    SETTINGS.write_text(json.dumps({"gameDirectory": str(game_directory)}, indent=2) + "\n", encoding="utf-8")

    if not VENV.exists():
        print("Creating the isolated Python environment…", flush=True)
        result = subprocess.run([sys.executable, "-m", "venv", str(VENV)], cwd=ROOT, check=False)
        if result.returncode:
            return result.returncode
    venv_python = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    print("Installing the Python packet decoder dependency…", flush=True)
    result = subprocess.run(
        [str(venv_python), "-m", "pip", "install", "-r", str(ROOT / "packet-log" / "requirements.txt")],
        cwd=ROOT,
        check=False,
    )
    if result.returncode:
        return result.returncode
    print("Installing the project's Node packages…", flush=True)
    result = subprocess.run(npm_command(), cwd=ROOT, check=False)
    if result.returncode:
        return result.returncode

    print("\nSetup is complete. Start the menu with the run_replay launcher in this folder.")
    print(f"Game data folder saved locally: {game_directory}")
    print("Your game files and replay captures are not copied or uploaded.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (EOFError, KeyboardInterrupt):
        print("\nSetup cancelled.")
        raise SystemExit(130)
