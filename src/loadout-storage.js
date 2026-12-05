export function storageCapacityLabel(storage, children) {
  if (!storage) return '';
  const { slots, space, maxSize } = storage;
  const occupied = children?.filter(({ kind }) => kind === 'With').length || 0;
  const remaining = Math.max(0, slots - occupied);
  return [
    slots > 0 ? `${remaining} of ${slots} slots free` : '',
    slots > 0 && occupied > slots ? `${occupied - slots} over capacity` : '',
    space > 0 ? `${space} space` : '',
    maxSize ? `Max size ${maxSize}` : '',
  ].filter(Boolean).join(' · ') || 'Storage';
}
