const packedItems = (children) => (children || []).filter(({ kind }) => kind === 'With');
const sizes = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Massive'];

const sizeRank = (size) => sizes.indexOf(size || 'Small') + 1;
const matchesDefinition = (item, ids) => ids?.some((id) => item.id === id || item.id?.startsWith(id + '.'));

function spaceCost(item) {
  return item?.storageCost > 0 ? item.storageCost : sizeRank(item?.size);
}

function remainingSpace(storage, packed, catalog, sources) {
  return storage.space - packed.reduce((sum, item) =>
    sum + spaceCost(catalog.get(sources.get(item)?.slug || item.slug)), 0);
}

export function storageIsFull(storage, children, catalog, sources) {
  if (!storage) return false;
  const packed = packedItems(children);
  return (storage.slots > 0 && packed.length >= storage.slots)
    || (storage.space > 0 && remainingSpace(storage, packed, catalog, sources) <= 0);
}

export function storageAccepts(storage, item, children, catalog, sources, containerSize) {
  if (!storage || !item || storageIsFull(storage, children, catalog, sources)) return false;
  if (matchesDefinition(item, storage.never) || (storage.holds?.length && !matchesDefinition(item, storage.holds))) return false;
  if (item.storage && sizeRank(item.size) >= sizeRank(containerSize)) return false;
  const maxSize = sizeRank(storage.maxSize);
  if (maxSize && sizeRank(item.size) > maxSize && !matchesDefinition(item, storage.oversize)) return false;
  return !(storage.space > 0) || remainingSpace(storage, packedItems(children), catalog, sources) >= spaceCost(item);
}

export function storageCapacityLabel(storage, children) {
  if (!storage) return '';
  const { slots, space, maxSize } = storage;
  const occupied = packedItems(children).length;
  const remaining = Math.max(0, slots - occupied);
  return [
    slots > 0 ? `${remaining} of ${slots} slots free` : '',
    slots > 0 && occupied > slots ? `${occupied - slots} over capacity` : '',
    space > 0 ? `${space} space` : '',
    maxSize ? `Max size ${maxSize}` : '',
  ].filter(Boolean).join(' · ') || 'Storage';
}
