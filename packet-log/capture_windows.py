#!/usr/bin/env python3
"""Capture a Gruntz server on Windows with Wireshark's dumpcap and decode live."""

import atexit
import ctypes
import json
import os
import queue
import re
import shutil
import signal
import subprocess
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path

from capture_common import DEFAULT_SERVER, resolve_server, server_hostname


ROOT = Path(__file__).resolve().parents[1]
PACKET_LOG = ROOT / "packet-log"
CAPTURES = PACKET_LOG / "captures"
BUILDER = ROOT / "scripts" / "build-replay.mjs"


def find_dumpcap():
    configured = os.environ.get("DUMPCAP_PATH")
    if configured and Path(configured).is_file():
        return configured
    found = shutil.which("dumpcap")
    if found:
        return found
    for base in (os.environ.get("ProgramFiles"), os.environ.get("ProgramFiles(x86)")):
        if base:
            candidate = Path(base) / "Wireshark" / "dumpcap.exe"
            if candidate.is_file():
                return str(candidate)
    return None


def select_interface(dumpcap):
    result = subprocess.run([dumpcap, "-D"], capture_output=True, text=True, check=False)
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or "Wireshark could not list capture interfaces.")
    interfaces = []
    for line in result.stdout.splitlines():
        match = re.match(r"\s*(\d+)\.\s+(.+)", line)
        if match:
            interfaces.append((match.group(1), match.group(2)))
    if not interfaces:
        raise RuntimeError("Wireshark did not report any capture interfaces. Check that Npcap is installed.")
    print("Network interfaces:")
    for number, name in interfaces:
        print(f"  {number}. {name}")
    valid = {number for number, _name in interfaces}
    while True:
        answer = input("Choose the interface used by the game: ").strip()
        if answer in valid:
            return answer
        print("Enter one of the listed interface numbers.")


def is_administrator():
    try:
        return bool(ctypes.windll.shell32.IsUserAnAdmin())
    except (AttributeError, OSError):
        return False


def request_administrator():
    python_exe = sys.executable
    if Path(python_exe).stem.lower() == "pythonw":
        python_exe = str(Path(python_exe).with_name("python.exe"))
    arguments = subprocess.list2cmdline([str(Path(__file__).resolve()), *sys.argv[1:]])
    shell_execute = ctypes.windll.shell32.ShellExecuteW
    shell_execute.restype = ctypes.c_void_p
    result = shell_execute(None, "runas", python_exe, arguments, str(ROOT), 1)
    if result is None or result <= 32:
        print("Administrator permission was not granted. The logger did not start.", file=sys.stderr)
        return False
    return True


def ask_server():
    while True:
        value = input(f"Game server IP or URL [{DEFAULT_SERVER}]: ").strip() or DEFAULT_SERVER
        try:
            address = resolve_server(value)
            hostname = server_hostname(value)
            if hostname != address:
                print(f"Resolved {hostname} to {address}.")
            return address
        except ValueError as error:
            print(error)


def ask_port():
    while True:
        value = input("Server UDP port (leave blank for all UDP ports to this IP): ").strip()
        if not value:
            return None
        if value.isdigit() and 1 <= int(value) <= 65535:
            return int(value)
        print("Enter a UDP port from 1 to 65535, or leave it blank.")


def stop_process(process):
    if process is None or process.poll() is not None:
        return
    try:
        if os.name == "nt":
            process.send_signal(signal.CTRL_BREAK_EVENT)
        else:
            process.send_signal(signal.SIGINT)
        process.wait(timeout=5)
    except (OSError, subprocess.TimeoutExpired):
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


def main():
    if os.name == "nt" and not is_administrator():
        print("Windows will ask for administrator permission to capture network traffic.", flush=True)
        return 0 if request_administrator() else 1
    dumpcap = find_dumpcap()
    if not dumpcap:
        print("Wireshark dumpcap was not found. Install Wireshark with Npcap, then run the logger again.", file=sys.stderr)
        return 1
    interface = select_interface(dumpcap)
    server = ask_server()
    port = ask_port()
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    capture_id = f"gruntz-{timestamp}"
    CAPTURES.mkdir(parents=True, exist_ok=True)
    active_marker = CAPTURES / ".active-capture.json"
    active_marker.write_text(json.dumps({"paths": [str(CAPTURES / f"{capture_id}.jsonl"), str(CAPTURES / f"{capture_id}.pcap")]}), encoding="utf-8")
    atexit.register(lambda: active_marker.unlink(missing_ok=True))
    pcap_path = CAPTURES / f"{capture_id}.pcap"
    log_path = CAPTURES / f"{capture_id}.jsonl"
    status_path = CAPTURES / f"{capture_id}.status.log"
    stop_path = CAPTURES / f"{capture_id}.stop"
    stop_path.unlink(missing_ok=True)
    capture_filter = f"udp and host {server}" + (f" and port {port}" if port else "")
    decoder_command = [
        sys.executable, str(PACKET_LOG / "decode.py"), "--pcap", "-", "--server", server, "--include-raw",
    ]
    if port:
        decoder_command.extend(["--port", str(port)])

    watcher = ui = dump = decoder = None
    status_file = status_path.open("w", encoding="utf-8")
    print(f"Capturing UDP traffic to/from {server}{':' + str(port) if port else ''}.")
    print(f"Interface: {interface}. Capture: {pcap_path}")
    print("Press Q or Escape in the status panel to stop and finalize replay rounds.\n", flush=True)
    packet_queue = queue.Queue()
    reader_thread = None
    try:
        with pcap_path.open("wb") as pcap_file, log_path.open("wb") as jsonl_file:
            watcher = subprocess.Popen(
                [sys.executable, str(PACKET_LOG / "split_rounds.py"), str(log_path), "--watch", "--interval", "15",
                 "--build-script", str(BUILDER)],
                cwd=ROOT, stdout=status_file, stderr=subprocess.STDOUT,
                creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if os.name == "nt" else 0,
            )
            ui = subprocess.Popen(
                [sys.executable, str(PACKET_LOG / "logger_ui.py"), str(log_path), str(pcap_path), str(CAPTURES), str(status_path),
                 "--stop-file", str(stop_path)],
                cwd=ROOT,
            )
            decoder = subprocess.Popen(decoder_command, cwd=ROOT, stdin=subprocess.PIPE, stdout=jsonl_file)
            dump = subprocess.Popen(
                [dumpcap, "-q", "-i", interface, "-f", capture_filter, "-w", "-", "-F", "pcap"],
                cwd=ROOT, stdout=subprocess.PIPE,
                creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if os.name == "nt" else 0,
            )
            def read_dump():
                try:
                    while True:
                        data = dump.stdout.read(65536)
                        packet_queue.put(data)
                        if not data:
                            return
                except OSError as error:
                    packet_queue.put(error)

            reader_thread = threading.Thread(target=read_dump, daemon=True)
            reader_thread.start()
            stop_requested = False
            while True:
                if stop_path.exists() and not stop_requested:
                    stop_requested = True
                    print("\nStopping capture and finalizing completed replays…", flush=True)
                    stop_process(dump)
                try:
                    packet_bytes = packet_queue.get(timeout=0.2)
                except queue.Empty:
                    continue
                if isinstance(packet_bytes, OSError):
                    raise packet_bytes
                if not packet_bytes:
                    break
                pcap_file.write(packet_bytes)
                pcap_file.flush()
                decoder.stdin.write(packet_bytes)
                decoder.stdin.flush()
    except KeyboardInterrupt:
        print("\nStopping capture and finalizing the current round…", flush=True)
    except (OSError, BrokenPipeError) as error:
        print(f"Capture stopped: {error}", file=sys.stderr)
    finally:
        stop_process(dump)
        if dump and dump.stdout:
            dump.stdout.close()
        if reader_thread:
            reader_thread.join(timeout=2)
        if decoder and decoder.stdin:
            try:
                decoder.stdin.close()
            except OSError:
                pass
        if decoder:
            decoder.wait()
        stop_process(watcher)
        stop_process(ui)
        status_file.close()
        stop_path.unlink(missing_ok=True)

    if dump and dump.returncode not in (0, 1, 130, -signal.SIGINT, -signal.SIGTERM):
        print(f"dumpcap exited with status {dump.returncode}.", file=sys.stderr)
        return dump.returncode
    result = subprocess.run(
        [sys.executable, str(PACKET_LOG / "split_rounds.py"), str(log_path),
         "--archive-dir", str(CAPTURES / "sessions"), "--build-script", str(BUILDER)],
        cwd=ROOT,
        check=False,
    )
    active_marker.unlink(missing_ok=True)
    retention = subprocess.run([sys.executable, str(PACKET_LOG / "replay_storage.py"), "--apply"], cwd=ROOT, check=False)
    print(f"Capture saved: {pcap_path}")
    print(f"Decoded log saved: {log_path}")
    return result.returncode or retention.returncode


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (EOFError, KeyboardInterrupt):
        print("\nCapture cancelled.")
        raise SystemExit(130)
