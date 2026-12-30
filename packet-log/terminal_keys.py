"""Small cross-platform helpers for reading a single terminal key."""

import os
import select
import signal
import subprocess
import sys
import time


class TerminalKeys:
    def __init__(self):
        self.stream = sys.stdin
        self.original = None

    def __enter__(self):
        if os.name != "nt" and self.stream.isatty():
            import termios

            self.original = termios.tcgetattr(self.stream.fileno())
            mode = termios.tcgetattr(self.stream.fileno())
            mode[3] &= ~(termios.ICANON | termios.ECHO)
            mode[6][termios.VMIN] = 0
            mode[6][termios.VTIME] = 0
            termios.tcsetattr(self.stream.fileno(), termios.TCSADRAIN, mode)
        return self

    def __exit__(self, *_args):
        if self.original is not None:
            import termios

            termios.tcsetattr(self.stream.fileno(), termios.TCSADRAIN, self.original)

    def read(self):
        if not self.stream.isatty():
            return None
        if os.name == "nt":
            import msvcrt

            if not msvcrt.kbhit():
                return None
            key = msvcrt.getwch()
            if key in ("\x00", "\xe0") and msvcrt.kbhit():
                msvcrt.getwch()
                return None
            return key
        readable, _, _ = select.select([self.stream], [], [], 0)
        return self.stream.read(1) if readable else None


def is_exit_key(key):
    return key in ("q", "Q", "\x1b")


class ToolCancelled(Exception):
    pass


def input_or_cancel(prompt):
    answer = input(prompt).strip()
    if answer.lower() in {"q", "quit", "esc", "escape"}:
        raise ToolCancelled()
    return answer


def run_until_exit_key(command, cwd=None):
    """Run a non-interactive child; Q/Escape asks it to stop and clean up."""
    process = subprocess.Popen(
        command,
        cwd=cwd,
        creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if os.name == "nt" else 0,
        start_new_session=os.name != "nt",
    )
    with TerminalKeys() as keys:
        while process.poll() is None:
            if is_exit_key(keys.read()):
                print("\nStopping the current operation and cleaning up…", flush=True)
                if os.name == "nt":
                    process.send_signal(signal.CTRL_BREAK_EVENT)
                else:
                    os.killpg(process.pid, signal.SIGINT)
                try:
                    process.wait(timeout=30)
                except subprocess.TimeoutExpired:
                    if os.name == "nt":
                        subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"],
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
                    else:
                        try:
                            os.killpg(process.pid, signal.SIGTERM)
                        except OSError:
                            process.terminate()
                    process.wait()
                return 130
            time.sleep(0.05)
    return process.returncode
