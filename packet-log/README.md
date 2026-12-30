# Local Gruntz traffic log

For the end-user Windows/Linux installation steps, see [GRUNTZ Replay Tools](REPLAY_README.md). This document keeps the capture and replay implementation details.

This local tool passively records UDP packets to and from a server address you provide. It does not inject packets, modify traffic, hook the game process, or upload captures. It cannot promise that the game or anti-cheat cannot detect OS-level capture. `captures/` is ignored by Git because packet captures can contain chat and other private game data.

## Capture

The tool defaults to `uswest.playgruntz.net`, resolves it to an IP address, and captures that endpoint. You can enter another IPv4/IPv6 address or URL host if the game server changes. The optional UDP port is separate from any port written in a URL.

```sh
./packet-log/capture.sh [SERVER_IP_OR_URL] [SERVER_UDP_PORT]
```

Linux requests sudo permission before creating the logger UI and watcher, then uses `tcpdump` to capture only UDP traffic matching the resolved server IP. Windows requests administrator permission through UAC before listing interfaces or starting Wireshark's `dumpcap` with Npcap. Both save a private `.pcap`, write a JSONL log beside it, and show a refreshing status panel with recent packet and decoded-event counts, current round details, replay artifacts, and the latest round boundary. The panel explicitly reports match completion and replay processing progress. If the client disconnects before receiving the round summary, the logger finalizes the replay when it has evidence the client entered gameplay; disconnecting in the lobby alone does not create a replay. Press Q or Escape in the status panel to stop capture and finalize completed replay logs.

## Decode an existing capture

```sh
python3 packet-log/decode.py --pcap packet-log/captures/FILE.pcap --server SERVER_IP [--port SERVER_UDP_PORT]
```

The live capture enables `--include-raw`: JSONL contains a base64 copy of every matching UDP payload and every complete application message after RakNet and game-fragment reassembly. This preserves RakNet control packets, unknown message payloads, and fields the decoder has not named yet. The pcap remains the primary exact capture, including its packet headers.

While capture is running, `capture.sh` watches for the server's end-of-round result packets (report, manifest, awards, promotions, or last words), waits for the result burst to settle, then builds the replay without moving live files. A new match start also closes and processes a previous completed match immediately. The watcher recognizes RakNet disconnect/lost-connection notifications and closes the current segment only when it has seen gameplay evidence such as a spawn grant or active phase. It handles a capture whose name already matches its single round start, rather than mistaking that source file for an already-split output. A round includes its final stats, manifest, awards, promotions, and last words, but excludes lobby playback. Live capture builds the normal compressed frame/event/item/character artifacts and does not render an MP4. On stop, the watcher exits and the source JSONL and pcap move into `captures/sessions/`. Round files retain their event data. The `roundNumber` in `JoinResponse` and `MapAssigned` packets lets the builder join segments from a disconnect and later rejoin to the same round; the gap between captured segments is kept visible on the replay timeline. A capture with no complete round remains intact. To split completed rounds from an existing active capture without moving the source files, use `python3 packet-log/split_rounds.py packet-log/captures/FILE.jsonl --snapshot --build-script scripts/build-replay.mjs`. A stopped session can be split with `python3 packet-log/split_rounds.py packet-log/captures/FILE.jsonl --build-script scripts/build-replay.mjs`.

The builder writes `captures/<round>.replay/meta.json`, floor-specific 5 Hz frame images in 10-second gzip chunks, and a separate compressed event index in 30-second gzip chunks. Each frame is one SVG overlay per floor: enemy death markers first, then transient event marks and vehicle positions, followed by enemy units and player dots. The replay player and any selected follow target are green; player dots render above enemies, and crowded tiles use the same triangle grouping for live and dead markers. Vehicle hulls, cabin tiles, and tail strike boxes follow the full 32-step heading; occupants on vehicle layers are projected from their local cabin tiles onto the world map. Unknown unrostered actors use a neutral marker, and removed Xeno embryos are recorded as dead enemies. The replay page requests only the selected floor and nearby time window; tile lookups read the compact event index instead of rescanning the raw capture. Phase transitions and the local player's down/revive/death transitions are saved in metadata and shown as labeled, clickable timeline markers. Repeated medical events within three minutes are grouped into one compact marker with counts and symbols. Player movement history appears as dim green dots that fade over ten seconds; the current player marker stays bright green. Timeline labels scroll within the controls rather than widening the page. When a world-update block cannot be decoded, the timeline reports that phase history may be incomplete.

The builder keeps raw logs by default. This is intentional while the artifacts are being checked. To remove older raw round JSONL files after review, run `node scripts/build-replay.mjs --cleanup packet-log/captures/ROUND.jsonl`; cleanup only removes fully decoded, complete rounds outside the newest three. It removes an archived session JSONL and pcap only when every split round from that session has a validated artifact; the newest three per-round JSONL files remain. Any parse errors, unknown or not field-decoded messages, partially decoded chunk events, missing map data, or missing round-end marker keep that session's raw files. Capture itself does not enable cleanup. When prerendering is enabled, the four-floor MP4 is generated as an additional artifact and does not replace the frame, event, item-history, character, or raw-log outputs.

To force a rebuild of existing replay artifacts from their retained round JSONL files, preview the selection and then run:

```sh
python3 packet-log/reprocess_replays.py --dry-run
python3 packet-log/reprocess_replays.py
```

The main menu includes **Rebuild retained replay artifacts** for this operation. Before rebuilding, it applies saved retention limits so expired artifacts are not needlessly rebuilt. Then it rebuilds every remaining `.replay` directory that still has its matching raw round JSONL. It skips artifacts whose raw source was removed and preserves an existing MP4 during a core-artifact rebuild. Add one or more replay IDs to limit the work. Pass `--prerender` to regenerate the MP4s too; that requires the replay-only local server at `http://127.0.0.1:5174`, Chrome/Chromium, and FFmpeg. Saved storage limits are reapplied after rebuilding.

Choose **Replay storage options** from the master menu to set the number of retained raw round logs, retained replay artifact folders, and maximum saved replay size in GB. Defaults are 3 raw rounds, 10 artifacts, and 15 GB. The master menu displays the configured limits and current replay, artifact, and disk usage counts. A size cap removes the oldest saved replay pair until the retained data fits; archived session logs and pcaps also count toward the cap and are removed oldest-first if needed. Active capture files count toward the cap but are protected; if the active capture alone exceeds the cap, it is kept intact and the tool reports the overage. The cap has a 1 GB minimum. Q or Escape during rebuilding or video rendering requests a clean stop and removes temporary files. At a text prompt, enter Q and press Enter to cancel. When those tools or storage settings finish normally, their window shows a Q/Escape close prompt.

The default estimate is based on local samples: complete replay artifacts, including their MP4s, range from about 119 MB to 595 MB, and raw round logs range from about 311 MB to 2.03 GB. Ten artifacts plus three raw rounds are estimated at about 2.1–12.0 GB. A 15 GB default cap gives about 25% headroom above the high estimate. User captures can be larger or smaller.

To interactively render a replay video, choose a saved replay, all floors or one floor, a full-round or specific time range, the zoom, the camera center behavior, and whether to split it into Discord-sized clips:

```sh
python3 packet-log/create_replay_video.py
```

Times are relative to the captured round start, with lobby time excluded. Zoom can be maximum, fit map, or a chosen number of tiles high. For the camera, enter `F` to follow the local player or `C` to keep a fixed map center; the fixed option asks for a tile coordinate. The tool starts the local replay server on port 5174 when it is not already running. Videos go under `videos/<map>_<mode>_<replay-id>/<video-request>/`; all clips from one Discord request stay together, and repeated requests get a new suffixed folder. Use `--dry-run` to preview the files without starting the renderer, or `--output-dir PATH` to choose a different parent folder.

The four workflows are also available from one menu:

```sh
python3 packet-log/gruntz_toolbox.py
```

Choose live capture, replay reprocessing, replay video creation, or the replay-only localhost site. Each choice opens in its own terminal window, so the master menu stays available and multiple tools can run concurrently. The logger option asks for the server IP and optional UDP port before opening its terminal. A terminal emulator (`x-terminal-emulator`, GNOME Terminal, Konsole, or xterm) is required for concurrent launches; if none is installed, the menu reports that instead of blocking on one tool.

The replay-only site runs at `http://127.0.0.1:5174/replay`, separate from the main site on port 5173. It redirects `/` to `/replay` and returns 404 for other page routes. `/map` remains available as an internal terrain background used by the replay viewer. Press Q or Escape in its terminal window to stop it cleanly. Port 5174 is strict: if it is already in use, the site reports the conflict rather than choosing a different port.

Future replay work: map layers currently use the map's authored/static state. A later pass should replay construction, damage, and destruction of walls, windows, fences, and other map objects so the background changes as the round changes.

The decoder handles classic pcap files, common Ethernet/Linux capture link types, RakNet connected frames (including split-message reassembly), and the game's own fragment messages. It reassembles game fragments by set and fragment index, so fragments can arrive out of order or interleave. It decodes chunk deltas and replay deltas, compressed and uncompressed keyframes, chunk subscriptions, vehicle poses, crew tracking/census, body verdicts, and client movement/aim/fire/throw inputs. Chunk events include movement, reagent and needs deltas, health, blood, gunfire, AI aggro, and many combat and structure updates. Reagent updates contain the holder's current reagent mix, not a dose-sized increment. Each decoded reagent has its local display name, definition ID, and amount in U; each event also has the server tick and an approximate tick time at 20 ticks per second. Entity IDs and global tile coordinates let you follow a holder across updates and compare its movement with your own position. Keyframes expose compact health state and limb damage stages, appearance and limb configuration, and current reagent contents. The alternate 84-byte health component and other flag-controlled keyframe fields (including some inventory-slot and machine/object state) remain opaque in the structured output; the complete message payload is still retained in `payload_b64` for later decoding. The final summary reports incomplete or invalid game-fragment sets; these may indicate packets missed by the capture or a set split across capture boundaries.

## Coffee investigation

The name lookup follows this machine's `Content/Core/mod.toml` definition order and the network's one-based reagent index. If the server is on a different build, an index may have a different name; keep that in mind when comparing with a server patch. Watch for `ReagentDelta` events on the player body and note the event's `entity`, `server_tick`, and `reagents`. A disappearing coffee entry means the server sent an updated mix without that reagent. The packets show the state the server sent to this client, not every internal metabolism calculation or state the server chose not to replicate.

Many less common control messages are still identified by message name but retained as raw bytes rather than interpreted field by field. Live capture processes use the decoder version that was loaded when capture began; after changing the decoder, rerun it against the saved `.pcap` to apply the new field layouts. Some uncommon variable-sized entity state records or specialized chunk events may still be undecoded. If one appears, the decoder marks `event_decode_stopped` for that chunk block and continues with other blocks and packets, while the raw message remains available for a later decoder pass. Keep both `.pcap` and JSONL private; they can include chat, player positions, and other players' replicated state.
