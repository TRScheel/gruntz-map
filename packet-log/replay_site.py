#!/usr/bin/env python3
"""Start the local replay-only web viewer on port 5174."""

import os
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
PORT = 5174


def main():
    environment = os.environ.copy()
    environment['GRUNTZ_REPLAY_ONLY'] = '1'
    environment['PORT'] = str(PORT)
    print(f"Starting the local replay viewer at http://127.0.0.1:{PORT}/replay", flush=True)
    print("Press Ctrl-C in this terminal to stop the viewer.\n", flush=True)
    try:
        command = (
            ['cmd', '/d', '/c', f'npm run dev -- --host 127.0.0.1 --port {PORT} --strictPort']
            if os.name == 'nt'
            else ['npm', 'run', 'dev', '--', '--host', '127.0.0.1', '--port', str(PORT), '--strictPort']
        )
        return subprocess.run(
            command,
            cwd=ROOT,
            env=environment,
            check=False,
        ).returncode
    except KeyboardInterrupt:
        print("\nReplay viewer stopped.")
        return 0
    except OSError as error:
        print(f"Could not start the replay viewer: {error}", file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
