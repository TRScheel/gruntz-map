export const spacecashId = 'Obj.Item.Spacecash';

export function spacecashDenomination(id) {
  const match = /^Obj\.Item\.Spacecash\.C(\d+)$/i.exec(id);
  return match ? Number(match[1]) : null;
}

export function matchesItemDefinition(id, requestedId) {
  return id === requestedId || (requestedId === spacecashId && spacecashDenomination(id) !== null);
}
