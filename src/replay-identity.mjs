const ertLoadoutPattern = /^Loadout\.Ert(?:\.|$)/i;
const ertCallsignPattern = /^(?:eng|engr|engineer|med[a-z0-9]*|uscm|usmc)$/i;

export function isErtName(value) {
  const firstToken = String(value || '').trim().split(/[\s._-]/, 1)[0];
  return ertCallsignPattern.test(firstToken);
}

export function isErtUnit(unit = {}) {
  const loadoutId = unit?.loadoutId || unit?.rosterLoadoutId || '';
  return ertLoadoutPattern.test(String(loadoutId))
    || [unit?.name, unit?.rosterName, unit?.playerName].some(isErtName);
}
