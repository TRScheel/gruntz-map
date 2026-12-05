export const spacecashId = 'Obj.Item.Spacecash';

export function spacecashDenomination(id) {
  const match = /^Obj\.Item\.Spacecash\.C(\d+)$/i.exec(id);
  return match ? Number(match[1]) : null;
}

export function matchesItemDefinition(id, requestedId) {
  if (Array.isArray(requestedId)) return requestedId.some((item) => matchesItemDefinition(id, item));
  return id === requestedId || (requestedId === spacecashId && spacecashDenomination(id) !== null);
}
