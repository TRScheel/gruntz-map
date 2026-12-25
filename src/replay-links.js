const gruntzMapperOrigin = 'https://gruntzmapper.com';

export function makeGruntzMapperItemUrl(slug) {
  return `${gruntzMapperOrigin}/item/${encodeURIComponent(slug)}`;
}

export function makeGruntzMapperLoadoutUrl(loadoutId, { map, mode, replayImportData } = {}) {
  const url = new URL('/loadout', gruntzMapperOrigin);
  url.searchParams.set('class', String(loadoutId));
  if (map) url.searchParams.set('map', map);
  if (mode) url.searchParams.set('mode', mode);
  if (replayImportData) url.hash = new URLSearchParams({ replayImportData }).toString();
  return url.toString();
}

export function encodeReplayLoadout(payload) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function decodeReplayLoadout(encoded) {
  const base64 = encoded.replaceAll('-', '+').replaceAll('_', '/');
  const padded = base64 + '='.repeat((4 - base64.length % 4) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}
