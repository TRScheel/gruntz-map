# GRUNTZ Replay Tools

This folder contains a local replay viewer and tools for rebuilding and making videos from saved rounds. The tools read your replay files on your computer. They do not upload them.

## What you need

- Windows 10/11 or a current Linux desktop.
- Python 3.10 or newer. The setup creates a private `.venv` and installs the decoder's LZ4 package into it.
- Node.js 22.12 or newer, including npm. npm installs the website's JavaScript packages.
- Your own Ahwoo Gruntz installation. Its files stay where they are; setup only saves the folder path.
- For MP4 creation: Google Chrome or Chromium, and FFmpeg available on your PATH. If they are installed somewhere unusual, set `CHROME_PATH` and `FFMPEG_PATH` to their executable files before launching the tools.
- For live packet capture: Wireshark with Npcap installed on Windows, or `tcpdump` and `sudo` on Linux. The logger requests administrator permission on Windows and sudo permission on Linux before capture starts.

## Install

Download or clone the project folder. Keep the folder together; do not move `packet-log` out of it.

**Windows:** double-click `packet-log\setup_replay.bat`. It asks for the Gruntz install folder. Choose the folder that contains `Content\Core\Maps`, not the `Maps` folder itself. Setup creates `.venv`, saves the game path in an ignored local settings file, and runs `npm ci`.

**Linux:** open a terminal in the project folder and run:

```sh
./packet-log/setup_replay.sh
```

If the script is not executable, run `bash packet-log/setup_replay.sh`. Setup asks for the folder containing `Content/Core/Maps`, creates `.venv`, saves that path locally, and runs `npm ci`.

Setup needs an internet connection while pip and npm download the decoder and website packages. The game files are never copied into the project.

## Start the tools

**Windows:** double-click `run_replay.bat`.

**Linux:** run `./run_replay.sh` from the project folder. If needed, use `bash run_replay.sh`.

The menu opens each selection in a separate terminal or console window. Leave the menu open to start another tool while the first one runs.

1. **Live packet logger** — records and builds rounds while you play. It defaults to `uswest.playgruntz.net`, resolves it to an IP address, and asks you to choose the active network interface. You can enter another IP address or URL host if needed. Linux asks for sudo permission before capture; Windows opens a UAC administrator prompt before listing interfaces and starting Npcap capture. Press Q or Escape in the status panel to stop and finalize completed replay logs.
2. **Rebuild retained replay artifacts** — first applies saved retention limits, then rebuilds older saved replays from retained raw round JSONL files. This avoids rebuilding artifacts that are due to be pruned. It lists what it can rebuild and skips any replay whose raw file is no longer kept.
3. **Create replay videos** — choose a replay, floor selection, time range, zoom, camera behavior, and optional 45-second Discord clips. Zoom can be maximum, fit map, or a chosen tile height. Enter `F` to follow the local player or `C` to use a fixed map center, then enter its tile coordinate. Requires Chrome/Chromium and FFmpeg.
4. **Replay-only local site** — starts the viewer at [http://127.0.0.1:5174/replay](http://127.0.0.1:5174/replay). It does not replace the main website on port 5173. Open that URL in your browser; press Q or Escape in the site's terminal to stop the server cleanly.
5. **Replay storage options** — choose how many raw rounds and replay artifacts to retain, and set the maximum saved replay storage in GB. Defaults are 3 raw rounds, 10 artifacts, and a 15 GB cap. The main menu shows the saved limits and current counts and disk usage. The cap removes the oldest saved replay data when needed. Active capture files count toward the cap, but are protected from deletion; older saved replays are removed first. If one active capture alone goes over the cap, it is kept intact and the tool reports the overage.

Press Q or Escape during rebuilding or video rendering to request a clean stop; temporary files and child processes are cleaned up before the window closes. At a text prompt, enter Q and press Enter to cancel. When those tools or storage settings finish normally, their window shows a Q/Escape close prompt.

The default estimate uses sizes measured from local samples: complete artifacts, including their MP4s, were about 119–595 MB each, and raw round logs were about 311 MB–2.03 GB each. With 10 artifacts and 3 raw rounds, that gives a rough total of 2.1–12.0 GB. The 15 GB cap leaves about 25% headroom above that estimate. Your rounds can be larger or smaller, so the cap is the final limit. **The max size on disk cannot be set below 1 GB.** Smaller limits can be too small for even one useful raw replay and its artifacts.

The local site serves only the replay viewer. Item-reference links and the player's loadout button open the matching pages on [gruntzmapper.com](https://gruntzmapper.com). A loadout link carries the selected class and captured inventory in its URL fragment; the hosted Loadout Builder reads it, imports the inventory, and clears the fragment from the address bar. Anyone you share that link with can see the captured player name and inventory until the link is opened, so treat it like replay data.

The viewer and video tool use port 5174. The video tool starts the local replay server automatically when it is not already running. If another program has occupied port 5174, stop it before rendering. Reprocessing does not need the viewer unless you select MP4 regeneration.

## Replay files and privacy

The menu looks in `packet-log/captures/`. Put replay artifact folders (`*.replay`) there. Keep the matching raw `.jsonl` file there too if you want to reprocess that replay. Storage settings are saved privately in `packet-log/settings.local.json`. Video output is saved under `videos/<map>_<mode>_<replay-id>/<video-request>/`. Each request gets its own folder, including all its Discord clips.

Captures and `.worklog` are ignored by Git. Packet captures can contain player names, chat, and positions. Keep them private and do not add them to a public release or commit.

## Troubleshooting

- **“Node.js and npm are required”**: install Node.js, close and reopen the setup window, then run setup again.
- **Game folder rejected**: select the parent folder that directly contains `Content`.
- **No map data in the viewer**: rerun setup and select the correct game folder.
- **Video says Chrome or FFmpeg is missing**: install Chrome/Chromium and FFmpeg, or set `CHROME_PATH` / `FFMPEG_PATH` to the executable paths and restart the menu.
- **Port 5174 is in use**: stop the other replay viewer window first.
- **Windows logger cannot see the server**: select the network adapter that carries your game traffic (usually the active Wi-Fi or Ethernet adapter). Make sure Wireshark/Npcap is installed and permitted to capture.
- **Capture permission was declined**: choose the live logger again and approve the Windows UAC prompt or enter your Linux sudo password. No capture starts without that permission.
