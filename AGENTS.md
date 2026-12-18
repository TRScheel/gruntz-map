# Repository Guidelines

## Project Structure

This repository contains a Vue 3 and Quasar map viewer built with Vite. The UI is in `src/` (`App.vue`, `main.js`, and `css/`); Node-based local API and game-file parsing live in `scripts/`. `index.html`, `vite.config.js`, and `package.json` configure the app. There is no checked-in test or asset directory. Game data is read from an existing Ahwoo Gruntz installation and should not be copied into the repository.

## Build and Development

- `npm install` installs dependencies.
- `npm run dev` starts the local API and Vite development server; open the URL it prints.
- For localhost review, always use port 5173. If another process is listening on 5173, identify and stop it before starting this app; do not silently move the review server to another port.
- `VITE_HOST=0.0.0.0 npm run dev` exposes the Vite UI to devices on the same LAN; use the computer's LAN IP and port 5173 on the device.
- `AHWOO_GAME_DIR=/path/to/Gruntz npm run dev` selects a non-default game installation. The default is `~/Games/Ahwoo/Gruntz`.
- `npm run build` creates the production bundle in `dist/`.
- `npm run preview` serves the built bundle locally for review.

## Code Style

Use the existing JavaScript ES module style, Vue single-file components, and SCSS. Indent with two spaces, use single quotes in JavaScript, and terminate statements with semicolons, matching the current source. Keep game-data parsing in `scripts/game-data.mjs` and UI behavior in `src/`. No formatter or linter is configured, so follow nearby code conventions.

## Testing

There is no test framework or test script configured. For changes, run `npm run build`; for UI or local API changes, also run `npm run dev` and verify the affected behavior in the browser. Testing data-dependent features requires a valid local game installation; use `AHWOO_GAME_DIR` when it is outside the default path. Do not commit game files or other private installation data.

## Commits and Pull Requests

The available history contains only the initial commit, so no established commit-message convention is evident. Use a short imperative subject that explains the change (for example, `Document local development workflow`). Pull requests should summarize user-visible behavior, list validation performed, and include screenshots for visible UI changes. Link a related issue when one exists.

## Configuration and Data

Keep local installation paths in the environment variable `AHWOO_GAME_DIR`; do not hard-code machine-specific paths or check in proprietary game assets. Vite serves the development API and UI on the same host and port. The host defaults to `127.0.0.1` and can be set with `VITE_HOST`.
