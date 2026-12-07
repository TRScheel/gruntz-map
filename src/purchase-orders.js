import { downloadDocumentJson, makeDocumentLink, readDocumentLink } from './shared-document.js';

const link = { path: '/atm-qm', key: 'orders', label: 'purchase plan' };
const libraryKey = 'gruntzmapper-purchase-library-v1';
export const purchaseDraftKey = 'gruntzmapper-purchase-draft-v1';
export const purchaseNames = { atm: 'ATM', qm: 'QM' };
// The ATM purchase message supports 12 distinct entries with at most 99 of each.
export const atmMaxLines = 12;
export const atmMaxQuantity = 99;
export const maxOrders = 32;

const plainText = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const gameId = /^[a-z0-9_.-]{1,160}$/i;

export function validatePurchasePlan(document) {
  if (document?.kind !== 'gruntzmapper-purchase-plan' || document.version !== 1
    || !Array.isArray(document.orders) || document.orders.length > maxOrders) {
    throw new Error('This is not a supported purchase plan.');
  }
  const orders = document.orders.map((order) => {
    if (!order || !Object.hasOwn(purchaseNames, order.vendor)
      || !Array.isArray(order.lines) || order.lines.length > atmMaxLines) {
      throw new Error('The plan contains an invalid order.');
    }
    const seen = new Set();
    const lines = order.lines.map((line) => {
      if (!line || typeof line.id !== 'string' || !gameId.test(line.id) || seen.has(line.id)
        || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > atmMaxQuantity) {
        throw new Error('The plan contains an invalid item or quantity.');
      }
      seen.add(line.id);
      return { id: line.id, quantity: line.quantity };
    });
    return { vendor: order.vendor, lines };
  });
  return {
    kind: document.kind, version: 1, name: plainText(document.name, 120) || 'Purchase plan',
    role: plainText(document.role, 160), map: plainText(document.map, 24), orders,
  };
}

export const makePurchaseLink = (document) => makeDocumentLink(validatePurchasePlan(document), link);
export async function readPurchaseLink(url) {
  const result = await readDocumentLink(url, link);
  return result === null ? null : validatePurchasePlan(result);
}
export const downloadPurchaseJson = (document, name) => downloadDocumentJson(document, name, 'purchase-plan');

export function readPurchaseFolders() {
  try {
    const folders = JSON.parse(localStorage.getItem(libraryKey));
    return Array.isArray(folders) ? folders.filter((folder) => folder?.id && folder.name && Array.isArray(folder.loadouts)) : [];
  } catch {
    return [];
  }
}

export const writePurchaseFolders = (folders) => localStorage.setItem(libraryKey, JSON.stringify(folders));

export function purchasePrice(entry, vendor, pricePercent) {
  if (vendor === 'qm' || entry.price === 0) return entry.price * 100;
  // The ATM rounds each discounted unit price to the nearest 50 cents, with a $1 minimum.
  return Math.max(100, Math.floor((entry.price * pricePercent + 25) / 50) * 50);
}

export function quotePurchase(order, entries, atmRules, qmRules, pricePercent) {
  const atm = order.vendor === 'atm';
  const known = order.lines.map((line) => ({ ...line, entry: entries.get(line.id) }));
  const separate = atm && known.some(({ entry }) => entry?.drop);
  let quantity = 0;
  let capacityUsed = 0;
  let subtotal = 0;
  let discount = 0;
  const lines = known.map((line) => {
    const { entry } = line;
    if (!entry) return line;
    const price = purchasePrice(entry, order.vendor, pricePercent);
    quantity += line.quantity;
    capacityUsed += atm && entry.stackMax ? Math.ceil(line.quantity * entry.pack / entry.stackMax) : line.quantity;
    subtotal += price * line.quantity;
    discount += (entry.price * 100 - price) * line.quantity;
    return { ...line, price, total: price * line.quantity };
  });
  const capacity = atm ? atmRules.slots : qmRules.crates;
  const fee = atm && order.lines.length ? atmRules.fee * 100 : 0;
  let issue = '';
  if (lines.some(({ entry }) => !entry)) issue = 'Some entries are missing from the current catalog.';
  else if (separate && (lines.length !== 1 || quantity !== 1)) issue = 'A separate ATM airdrop must be ordered on its own.';
  else if (atm && lines.length > atmMaxLines) issue = `ATM orders can have up to ${atmMaxLines} different items.`;
  else if (!separate && capacityUsed > capacity) issue = atm
    ? `This order exceeds the ${capacity}-slot ATM case.` : `This order exceeds the ${capacity}-crate QM limit.`;
  return { lines, capacityUsed, capacity, separate, subtotal, discount, fee, total: subtotal + fee, issue };
}

export function addPurchaseLine(order, id) {
  const lines = order.lines.map((line) => line.id === id ? { ...line, quantity: line.quantity + 1 } : line);
  if (!lines.some((line) => line.id === id)) lines.push({ id, quantity: 1 });
  return lines.some(({ quantity }) => quantity > atmMaxQuantity) ? null : { ...order, lines };
}
