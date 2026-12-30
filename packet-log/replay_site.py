#!/usr/bin/env python3
"""Start the local replay-only web viewer on port 5174."""

import os
import signal
import subprocess
import sys
import time
from pathlib import Path

from terminal_keys import TerminalKeys, is_exit_key


ROOT = Path(__file__).resolve().parents[1]
PORT = 5174


def stop_server(process):
    if process is None or process.poll() is not None:
        return process.returncode if process else 0
    try:
        if os.name == "nt":
            process.send_signal(signal.CTRL_BREAK_EVENT)
        else:
            os.killpg(process.pid, signal.SIGTERM)
        return process.wait(timeout=10)
    except (OSError, subprocess.TimeoutExpired):
        if os.name == "nt":
            subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
        else:
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except OSError:
                process.kill()
        return process.wait()


def main():
    environment = os.environ.copy()
    environment['GRUNTZ_REPLAY_ONLY'] = '1'
    environment['PORT'] = str(PORT)
    print(f"Starting the local replay viewer at http://127.0.0.1:{PORT}/replay", flush=True)
    print("Press Q or Escape in this terminal to stop the viewer cleanly.\n", flush=True)
    process = None
    try:
        command = (
            ['cmd', '/d', '/c', f'npm run dev -- --host 127.0.0.1 --port {PORT} --strictPort']
            if os.name == 'nt'
            else ['npm', 'run', 'dev', '--', '--host', '127.0.0.1', '--port', str(PORT), '--strictPort']
        )
        process = subprocess.Popen(
            command,
            cwd=ROOT,
            env=environment,
            creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if os.name == "nt" else 0,
            start_new_session=os.name != "nt",
        )
        with TerminalKeys() as keys:
            while process.poll() is None:
                if is_exit_key(keys.read()):
                    print("\nStopping the replay viewer…", flush=True)
                    return stop_server(process)
                time.sleep(0.05)
        return process.returncode
    except KeyboardInterrupt:
        print("\nReplay viewer stopped.")
        return stop_server(process)
    except OSError as error:
        print(f"Could not start the replay viewer: {error}", file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
