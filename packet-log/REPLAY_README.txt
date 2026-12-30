GRUNTZ REPLAY TOOLS
===================

This folder contains the local replay viewer and tools for rebuilding and
making videos from saved Gruntz rounds. Your captures stay on your computer.

WHAT YOU NEED
-------------

1. Windows 10/11 or a current Linux desktop.
2. Python 3.10 or newer.
3. Node.js 22.12 or newer, including npm.
4. Your own Ahwoo Gruntz installation.
5. For MP4 videos: Google Chrome or Chromium and FFmpeg.
6. For live capture: Wireshark with Npcap on Windows, or tcpdump and sudo on
   Linux. The logger requests administrator permission before capture starts.

INSTALL
-------

Keep the extracted Gruntz-Replay-Tools folder together. Do not move the
packet-log folder out of it.

WINDOWS

1. Double-click packet-log\setup_replay.bat.
2. When asked for the Gruntz install folder, choose the folder containing
   Content\Core\Maps. Choose its parent, not the Maps folder itself.
3. Wait for setup to finish. It creates a private Python environment, installs
   the needed Python and website packages, and remembers the game folder.
4. Double-click run_replay.bat to open the tools menu.

LINUX

1. Open a terminal in the extracted Gruntz-Replay-Tools folder.
2. Run: ./packet-log/setup_replay.sh
   If that does not work, run: bash packet-log/setup_replay.sh
3. Enter the folder containing Content/Core/Maps when setup asks.
4. Start the tools with: ./run_replay.sh
   If needed, run: bash run_replay.sh

Setup needs an internet connection to download the Python and website
packages. It does not copy your Gruntz game files into this folder.

USE THE MENU
------------

Each choice opens in its own terminal or console window. Keep the main menu
open to start another tool while one is running.

1. Live packet logger
   Records game traffic and builds replay files. It defaults to
   uswest.playgruntz.net, resolves it to an IP, and asks you to choose the
   active network interface. You can enter another IP address or URL host.
   Linux asks for sudo permission before capture; Windows opens a UAC prompt
   before listing interfaces and starting Npcap capture.
   Press Q or Escape in the status display to stop capture and finalize
   completed replay logs.
   The status display reports when a match is complete and when its replay is
   processing, ready, or failed. If you disconnect before the server sends
   match results, the logger processes the round when it has seen evidence
   that you entered gameplay. Leaving from the lobby alone does not create a
   replay.

2. Rebuild retained replay artifacts
   First applies saved retention limits, then rebuilds older saved replays from
   retained raw round JSONL files. This avoids rebuilding artifacts due to be
   pruned. It lists what it can rebuild and skips a replay if its raw file is
   no longer kept.

3. Create replay videos
   Choose the replay, floor, time range, zoom (maximum, fit map, or a tile
   height), camera (enter F to follow the player or C for a fixed map center),
   and optional Discord clips up to 45 seconds each. The fixed center asks for
   a tile coordinate. Chrome/Chromium and FFmpeg are required.

4. Replay-only local site
   Open http://127.0.0.1:5174/replay in your browser. Stop the site with
   Q or Escape in its terminal window. This local site serves only the replay
   viewer. Item-reference links and a player's loadout button open the matching
   page on https://gruntzmapper.com. A loadout link carries the class and
   captured inventory in its URL fragment; the hosted Loadout Builder imports
   it and then clears the fragment from the address bar. Anyone you share the
   link with can see the captured player name and inventory until it is opened.

5. Replay storage options
   Choose how many raw rounds and replay artifacts to retain, and set the
   maximum saved replay storage in GB. Defaults are 3 raw rounds, 10 artifacts,
   and a 15 GB cap. The cap removes the oldest saved replay data when needed.
   The main menu shows the saved limits and current counts and disk usage.
   Active capture files count toward the cap but are protected from deletion;
   older saved replays are removed first. If one active capture alone goes
   over the cap, it is kept intact and the tool reports the overage.

   The estimate uses local samples: complete artifacts, including their MP4s,
   were about 119–595 MB each, and raw round logs were about 311 MB–2.03 GB
   each. Ten artifacts and three raw rounds need roughly 2.1–12.0 GB. The
   15 GB cap leaves about 25% headroom above that estimate. Your rounds may
   differ, so the cap is the final limit. The max size on disk cannot be set
   below 1 GB; smaller limits can be too small for one useful raw replay and
   its artifacts.

   Press Q or Escape during rebuilding or video rendering to request a clean
   stop; temporary files and child processes are cleaned up. When those tools
   or storage settings finish normally, their window shows a Q/Escape prompt.
   At a text prompt, enter Q and press Enter to cancel.

REPLAY FILES AND PRIVACY
------------------------

Replay files belong in packet-log/captures. To rebuild a replay, keep its
matching raw .jsonl file there too. Video files are saved under videos, grouped
by map, game mode, replay, and a unique folder for each video request. All
clips from one Discord request are kept together.
Storage settings are saved privately in packet-log/settings.local.json.

Captures can contain player names, chat, and positions. Keep them private and
do not send or publish them with the tool.

HELP
----

If setup says Node.js or npm is missing, install Node.js, reopen the terminal,
and try setup again.

If the map does not load, run setup again and select the folder that directly
contains Content.

If video creation cannot find Chrome or FFmpeg, install them and make sure
they are available on PATH. If installed elsewhere, set CHROME_PATH and
FFMPEG_PATH to the executable files before opening the tools menu.

If Windows capture cannot find your server, check that Wireshark/Npcap is
installed and choose the network adapter currently used by your game.

If capture permission was declined, choose the live logger again and approve
the Windows UAC prompt or enter your Linux sudo password. No capture starts
without that permission.
