# Local Gruntz traffic log

This local tool passively records UDP packets to and from a server address you provide. It does not inject packets, modify traffic, hook the game process, or upload captures. It cannot promise that the game or anti-cheat cannot detect OS-level capture. `captures/` is ignored by Git because packet captures can contain chat and other private game data.

## Capture

Find the server IP and, if known, its UDP port from the active game connection (on Linux, `ss -uapn` can help identify the Gruntz UDP endpoint). Then run:

```sh
./packet-log/capture.sh SERVER_IP [SERVER_UDP_PORT]
```

The script asks `sudo tcpdump` to capture only UDP traffic matching that server, saves a private `.pcap`, and writes a JSONL log beside it. Press Ctrl-C to stop.

## Decode an existing capture

```sh
python3 packet-log/decode.py --pcap packet-log/captures/FILE.pcap --server SERVER_IP [--port SERVER_UDP_PORT]
```

The live capture enables `--include-raw`: JSONL contains a base64 copy of every matching UDP payload and every complete application message after RakNet and game-fragment reassembly. This preserves RakNet control packets, unknown message payloads, and fields the decoder has not named yet. The pcap remains the primary exact capture, including its packet headers.

While capture is running, `capture.sh` watches the append-only JSONL for `RoundEndReport`, waits until the post-round result packets have arrived and the next world update begins, then splits and builds the replay without moving the live files. A round includes its final stats, manifest, awards, promotions, and last words, but excludes lobby playback. The generated artifact folder also gets a four-floor `video.mp4`; the video supplements the normal compressed frame/event/item/character artifacts. On stop, the watcher exits and the source JSONL and pcap move into `captures/sessions/`. Round files retain their event data. A capture with no complete round remains intact. To split completed rounds from an existing active capture without moving the source files, use `python3 packet-log/split_rounds.py packet-log/captures/FILE.jsonl --snapshot --build-script scripts/build-replay.mjs`. A stopped session can be split with `python3 packet-log/split_rounds.py packet-log/captures/FILE.jsonl --build-script scripts/build-replay.mjs`.

The builder writes `captures/<round>.replay/meta.json`, floor-specific 5 Hz frame images in 10-second gzip chunks, and a separate compressed event index in 30-second gzip chunks. Each frame is one SVG overlay per floor: transient event marks and vehicle positions first, enemy units next, then friendly players, and the local player's marker last. `VehiclePoses` uses its world tile coordinates and recorded floor, so helicopters stay on the main map. The replay page requests only the selected floor and nearby time window; tile lookups read the compact event index instead of rescanning the raw capture. Phase transitions and the local player's down/revive/death transitions are saved in metadata and shown as labeled, clickable timeline markers. Repeated medical events within three minutes are grouped into one compact marker with counts and symbols. Player movement history appears as dim green dots that fade over ten seconds; the current player marker stays bright green. Timeline labels scroll within the controls rather than widening the page. When a world-update block cannot be decoded, the timeline reports that phase history may be incomplete.

The builder keeps raw logs by default. This is intentional while the artifacts are being checked. To remove older raw round JSONL files after review, run `node scripts/build-replay.mjs --cleanup packet-log/captures/ROUND.jsonl`; cleanup only removes fully decoded, complete rounds outside the newest three. It removes an archived session JSONL and pcap only when every split round from that session has a validated artifact; the newest three per-round JSONL files remain. Any parse errors, unknown or not field-decoded messages, partially decoded chunk events, missing map data, or missing round-end marker keep that session's raw files. Capture itself does not enable cleanup. A four-floor MP4 is planned as an additional artifact and must not replace these frame, event, item-history, character, or raw-log outputs.

Future replay work: map layers currently use the map's authored/static state. A later pass should replay construction, damage, and destruction of walls, windows, fences, and other map objects so the background changes as the round changes.

The decoder handles classic pcap files, common Ethernet/Linux capture link types, RakNet connected frames (including split-message reassembly), and the game's own fragment messages. It reassembles game fragments by set and fragment index, so fragments can arrive out of order or interleave. It decodes chunk deltas and replay deltas, compressed and uncompressed keyframes, chunk subscriptions, vehicle poses, crew tracking/census, body verdicts, and client movement/aim/fire/throw inputs. Chunk events include movement, reagent and needs deltas, health, blood, gunfire, AI aggro, and many combat and structure updates. Reagent updates contain the holder's current reagent mix, not a dose-sized increment. Each decoded reagent has its local display name, definition ID, and amount in U; each event also has the server tick and an approximate tick time at 20 ticks per second. Entity IDs and global tile coordinates let you follow a holder across updates and compare its movement with your own position. The final summary reports incomplete or invalid game-fragment sets; these may indicate packets missed by the capture or a set split across capture boundaries.

## Coffee investigation

The name lookup follows this machine's `Content/Core/mod.toml` definition order and the network's one-based reagent index. If the server is on a different build, an index may have a different name; keep that in mind when comparing with a server patch. Watch for `ReagentDelta` events on the player body and note the event's `entity`, `server_tick`, and `reagents`. A disappearing coffee entry means the server sent an updated mix without that reagent. The packets show the state the server sent to this client, not every internal metabolism calculation or state the server chose not to replicate.

Many less common control messages are still identified by message name but retained as raw bytes rather than interpreted field by field. Live capture processes use the decoder version that was loaded when capture began; after changing the decoder, rerun it against the saved `.pcap` to apply the new field layouts. Some uncommon variable-sized entity state records or specialized chunk events may still be undecoded. If one appears, the decoder marks `event_decode_stopped` for that chunk block and continues with other blocks and packets, while the raw message remains available for a later decoder pass. Keep both `.pcap` and JSONL private; they can include chat, player positions, and other players' replicated state.
