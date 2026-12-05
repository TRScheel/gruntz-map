const packedItems = (children) => (children || []).filter(({ kind }) => kind === 'With');

export function storageIsFull(storage, children, catalog, sources) {
  if (!storage) return false;
  const packed = packedItems(children);
  if (storage.slots > 0 && packed.length >= storage.slots) return true;
  if (storage.space > 0) {
    const storedSpace = packed.reduce((sum, item) => sum +
      (catalog.get(sources.get(item)?.slug || item.slug)?.storageCost || 0), 0);
    return storedSpace >= storage.space;
  }
  return false;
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
