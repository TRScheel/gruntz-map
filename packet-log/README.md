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

When capture stops, `capture.sh` splits the JSONL at detected round starts after a `RoundEndReport` (using `MapAssigned` or `SpawnGrant`) into one `gruntz-...-round-NN.jsonl` file per round. The original session JSONL and pcap move into `captures/sessions/`; the round files retain every log line and include inherited map metadata when needed. A capture with no recognized game start marker is left intact. You can split a stopped session manually with `python3 packet-log/split_rounds.py packet-log/captures/FILE.jsonl`.

The decoder handles classic pcap files, common Ethernet/Linux capture link types, RakNet connected frames (including split-message reassembly), and the game's own fragment messages. It reassembles game fragments by set and fragment index, so fragments can arrive out of order or interleave. It decodes chunk deltas and replay deltas, compressed and uncompressed keyframes, chunk subscriptions, vehicle poses, crew tracking/census, body verdicts, and client movement/aim/fire/throw inputs. Chunk events include movement, reagent and needs deltas, health, blood, gunfire, AI aggro, and many combat and structure updates. Reagent updates contain the holder's current reagent mix, not a dose-sized increment. Each decoded reagent has its local display name, definition ID, and amount in U; each event also has the server tick and an approximate tick time at 20 ticks per second. Entity IDs and global tile coordinates let you follow a holder across updates and compare its movement with your own position. The final summary reports incomplete or invalid game-fragment sets; these may indicate packets missed by the capture or a set split across capture boundaries.

## Coffee investigation

The name lookup follows this machine's `Content/Core/mod.toml` definition order and the network's one-based reagent index. If the server is on a different build, an index may have a different name; keep that in mind when comparing with a server patch. Watch for `ReagentDelta` events on the player body and note the event's `entity`, `server_tick`, and `reagents`. A disappearing coffee entry means the server sent an updated mix without that reagent. The packets show the state the server sent to this client, not every internal metabolism calculation or state the server chose not to replicate.

Many less common control messages are still identified by message name but retained as raw bytes rather than interpreted field by field. Live capture processes use the decoder version that was loaded when capture began; after changing the decoder, rerun it against the saved `.pcap` to apply the new field layouts. Some uncommon variable-sized entity state records or specialized chunk events may still be undecoded. If one appears, the decoder marks `event_decode_stopped` for that chunk block and continues with other blocks and packets, while the raw message remains available for a later decoder pass. Keep both `.pcap` and JSONL private; they can include chat, player positions, and other players' replicated state.
