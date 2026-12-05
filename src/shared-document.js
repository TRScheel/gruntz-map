const maxLinkLength = 8000;
const maxDocumentBytes = 1024 * 1024;

async function streamBytes(stream, limit, message) {
  const reader = stream.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error(message);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

export async function makeDocumentLink(document, { path, key, label }) {
  const sizeMessage = `This ${label} is too large for a share link. Export it as JSON instead.`;
  if (typeof CompressionStream === 'undefined') throw new Error(`This browser cannot create a compressed link. Export the ${label} as JSON instead.`);
  const stream = new Blob([JSON.stringify(document)]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = await streamBytes(stream, 6000, sizeMessage);
  const base64 = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const url = new URL(path, location.origin);
  url.hash = `${key}=${base64}`;
  if (url.href.length > maxLinkLength) throw new Error(sizeMessage);
  return url.href;
}

export async function readDocumentLink(url, { key, label }) {
  const { href, hash } = new URL(url);
  const prefix = `#${key}=`;
  if (!hash.startsWith(prefix)) return null;
  if (href.length > maxLinkLength) throw new Error(`This ${label} link is too long.`);
  if (typeof DecompressionStream === 'undefined') throw new Error(`This browser cannot open compressed ${label} links.`);
  const base64 = hash.slice(prefix.length);
  if (!/^[a-z0-9_-]+$/i.test(base64)) throw new Error(`This ${label} link contains invalid data.`);
  const compressed = Uint8Array.from(atob(base64.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const bytes = await streamBytes(stream, maxDocumentBytes, `This ${label} link expands beyond the document limit.`);
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function downloadDocumentFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const documentFileName = (name, fallback) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || fallback;

export function downloadDocumentJson(document, name, fallback) {
  downloadDocumentFile(new Blob([JSON.stringify(document, null, 2)], { type: 'application/json' }), `${documentFileName(name, fallback)}.json`);
}

export async function readDocumentFile(file, label) {
  if (file.size > 5 * maxDocumentBytes) throw new Error(`Choose a ${label} file smaller than 5 MB.`);
  return JSON.parse(await file.text());
}
