#!/usr/bin/env python3
"""Run one replay tool and keep its terminal open for a deliberate close key."""

import argparse
import subprocess
import sys
import time

from terminal_keys import TerminalKeys, is_exit_key


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("label")
    parser.add_argument("--pause", action="store_true", help="wait for Q or Escape after the tool has cleaned up")
    parser.add_argument("command", nargs=argparse.REMAINDER)
    args = parser.parse_args()
    command = args.command[1:] if args.command[:1] == ["--"] else args.command
    if not command:
        parser.error("a tool command is required after --")

    try:
        process = subprocess.Popen(command)
        try:
            result = process.wait()
        except KeyboardInterrupt:
            print(f"\nStopping {args.label}; waiting for cleanup…", flush=True)
            result = process.wait()
    except OSError as error:
        print(f"Could not start {args.label}: {error}", file=sys.stderr)
        result = 1

    if args.pause and result != 130 and sys.stdin.isatty():
        print(f"\n{args.label.capitalize()} finished. Press Q or Escape to close this window.", flush=True)
        with TerminalKeys() as keys:
            while not is_exit_key(keys.read()):
                time.sleep(0.05)
    return result


if __name__ == "__main__":
    raise SystemExit(main())
