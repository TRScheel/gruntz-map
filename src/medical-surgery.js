// The training patient is on a portable surgical bed (Adequate surface, no darkness penalty).
const bedPercent = 133;
const supported = new Set([
  'InciseSkin', 'RetractSkin', 'ClampVessels', 'CloseSkin', 'SutureSkin',
  'SawBone', 'PryOpenBone', 'PryOpenBrokenBone', 'PryCloseBone', 'MendBoneShut',
  'FixVein', 'GlueBone', 'SetBone',
  'OrganRepairChest', 'OrganRepairGroin', 'BrainRepair', 'RepairEyes',
]);

const gateLabels = {
  SkinCut: 'Cut', SkinOpen: 'Open', VesselsUnclamped: 'Unclamped', VesselsClamped: 'Clamped',
  BoneSawed: 'Bone sawn', BoneOpen: 'Bone open', BoneGlued: 'Glued',
};

function availableOperations(patient, rules, zone, gates, limb) {
  const encased = zone === 'head' || zone === 'chest';
  const exactZone = zone.charAt(0).toUpperCase() + zone.slice(1);
  return Object.entries(rules.surgeryOperations || {}).filter(([id, op]) =>
    supported.has(id) && !op.selfOnly
    && (op.zones.includes(exactZone) || (zone !== 'eyes' && (op.zones.includes('All') || (encased && op.zones.includes('Encased')))))
    && (!op.broken || limb.broken)
    && op.require.every((gate) => gates.includes(gate))
    && (!op.requireAny.length || op.requireAny.some((gate) => gates.includes(gate)))
    && !op.block.some((gate) => gates.includes(gate))
    && (id !== 'FixVein' || limb.internal > 0)
    && (!op.healsCavityOrgan || op.cavityOrgans.some((organ) => patient.organs[organ] > 0)));
}

export function surgeryFinding(patient, rules, zone) {
  const gates = patient.surgery[zone];
  const limb = patient.limbs.find(({ id }) => id === (zone === 'eyes' ? 'head' : zone));
  return {
    zone: zone === 'eyes' ? 'Eyes' : zone === 'chest' ? 'Chest' : limb.zone,
    state: Object.keys(gateLabels).filter((gate) => gates.includes(gate)).map((gate) => gateLabels[gate]).join(' · '),
    operations: availableOperations(patient, rules, zone, gates, limb).map(([id]) => id),
  };
}

export function prepareSurgery(patient, rules, zone, limb, item, canStitch) {
  const gates = patient.surgery[zone] || [];
  const match = availableOperations(patient, rules, zone, gates, limb)
    .filter(([id, op]) => item.surgeryTools[op.toolClass] && !(id === 'SutureSkin' && canStitch))
    .sort(([, left], [, right]) => right.priority - left.priority)[0];
  if (!match) return null;
  const [id, op] = match;
  const multiplier = Math.floor(item.surgeryTools[op.toolClass] * bedPercent / 100);
  const threshold = rules.surgeryTuning?.threshold ?? 250;
  const ticks = Math.max(1, Math.floor(op.ticks * Math.min(multiplier, threshold) / 100));
  const failChance = Math.min(99, Math.floor((rules.surgeryTuning?.failPerSecond ?? 25) * op.ticks
    * Math.max(0, multiplier - threshold) / 2000));
  return { kind: 'surgery', id, op, zone, limb, label: op.label, ticks, failChance, item };
}

export function finishSurgery(patient, action, painReduction, patientAwake) {
  const { zone, limb, op, item } = action;
  const painChance = patientAwake ? 2 * Math.floor(Math.max(0, op.painRequired - painReduction) / 100) : 0;
  if ((painChance && patient.random() * 100 < painChance) || (action.failChance && patient.random() * 100 < action.failChance)) {
    if (op.failBrute) limb.brute = Math.min(limb.cap, limb.brute + op.failBrute);
    if (op.failBurn) limb.burn = Math.min(limb.cap, limb.burn + op.failBurn);
    if (op.failFracture) limb.broken = true;
    if (op.failBleed) {
      limb.external = op.failBleed;
      limb.bleedCycles = op.failBleedTicks;
    }
    patient.message = `${op.label} failed on the ${limb.zone.toLowerCase()}.`;
    return;
  }

  if (op.consumesStack) item.surgeryStack -= 1;
  if (op.incise) {
    limb.external = 12;
    limb.bleedCycles = 300;
  }
  if (op.clamp) limb.external = Math.floor(limb.external * (bedPercent - 100) / 100);
  if (op.stopBleed) { limb.external = 0; limb.bleedCycles = 0; }
  if (op.fixBleed) limb.internal = 0;
  if (op.clearsBroken) limb.broken = false;
  if (op.clearsSplinted) limb.splinted = false;
  if (op.fractureChance && patient.random() * 100 < op.fractureChance) limb.broken = true;
  if (op.healOrgan) patient.organs[op.healOrgan] = Math.max(0, patient.organs[op.healOrgan] - op.healOrganAmount);
  if (op.healsCavityOrgan) {
    const organ = op.cavityOrgans.find((candidate) => patient.organs[candidate] > 0);
    if (organ) patient.organs[organ] = 0;
  }
  const gates = [...new Set([...(patient.surgery[zone] || []), ...op.set])].filter((gate) => !op.clear.includes(gate));
  if (op.clearZone || !gates.length) delete patient.surgery[zone];
  else patient.surgery[zone] = gates;
  const label = zone === 'eyes' ? 'eyes' : limb.zone.toLowerCase();
  patient.message = `${op.label} completed on the ${label}.`;
}
