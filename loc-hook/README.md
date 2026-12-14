# Local player location hook

This standalone .NET startup hook reads the local player's authoritative tile from the running game client. It writes a fresh JSON snapshot once per second and serves that snapshot on loopback at `http://127.0.0.1:8765/location.json`. The listener accepts browser requests only from the mapper's localhost development origin.

## Build and run on Linux

From the repository root:

```sh
dotnet publish loc-hook/LocHook.csproj -c Release -o loc-hook/publish
GRUNTZ_EXE="/path/to/Gruntz" ./loc-hook/run-game.sh
```

Keep the mapper's `npm run dev` server open in another terminal. On a localhost map page, a green `YOU` marker appears at the current player tile. Use **Go to player** to load and center the matching game map and floor.

The hook writes its snapshot and diagnostic log under the operating system's local application data directory, in `GruntzMapper/LocationHook/player-location.json` and `location-hook.log`. It does not send location data off the computer. The bridge binds only to `127.0.0.1`.

## Notes

- `DOTNET_STARTUP_HOOKS` starts the hook inside the game's bundled .NET runtime; Harmony patches the client's own prediction update once the game networking type is loaded.
- The overlay is enabled only on `localhost`, `127.0.0.1`, or `::1`; public builds can contain the code without contacting the bridge.
- The hook targets the current game client type and may need updates after a game assembly change. If the marker does not appear, check `location-hook.log` first.
