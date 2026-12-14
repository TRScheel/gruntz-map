#!/usr/bin/env sh
set -eu

if [ -z "${GRUNTZ_EXE:-}" ]; then
  echo "Set GRUNTZ_EXE to the game's executable, for example:" >&2
  echo "  GRUNTZ_EXE=\"/path/to/Gruntz\" ./loc-hook/run-game.sh" >&2
  exit 2
fi

if [ ! -x "$GRUNTZ_EXE" ]; then
  echo "Game executable is missing or not executable: $GRUNTZ_EXE" >&2
  exit 2
fi

HOOK_DLL="$(CDPATH= cd -- "$(dirname -- "$0")/publish" && pwd)/GruntzMapper.LocationHook.dll"
if [ ! -f "$HOOK_DLL" ]; then
  echo "Hook is not built. Run: dotnet publish loc-hook/LocHook.csproj -c Release -o loc-hook/publish" >&2
  exit 2
fi

export DOTNET_STARTUP_HOOKS="$HOOK_DLL${DOTNET_STARTUP_HOOKS:+:$DOTNET_STARTUP_HOOKS}"
exec "$GRUNTZ_EXE" "$@"
