export function isPill(item) {
  return item.slug?.startsWith('reagentcontainer-pill-');
}

export function pillBottleLabel(item) {
  if (!/^storage-pillbottle(?:-|$)/.test(item?.slug || '')) return '';
  const count = item.children?.filter(isPill).length || 0;
  return count ? ` (${count} ${count === 1 ? 'pill' : 'pills'})` : '';
}
