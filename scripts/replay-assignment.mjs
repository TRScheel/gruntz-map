const modeNames = ['Extended', 'Zombie Survival', 'Xeno Survival', 'Anomaly', 'Incursion'];

function payloadFor(row) {
  return row?.payload_b64 ? Buffer.from(row.payload_b64, 'base64') : null;
}

function assignmentFromPayload(payload, mapLengthOffset, source) {
  if (!payload || payload.length < mapLengthOffset + 2) return null;
  const mapLength = payload.readUInt16LE(mapLengthOffset);
  const mapOffset = mapLengthOffset + 2;
  if (mapLength < 4 || mapLength > 24 || payload.length < mapOffset + mapLength) return null;
  const mapId = payload.toString('ascii', mapOffset, mapOffset + mapLength);
  if (!/^[A-Z]{2,}\d{2,}$/.test(mapId)) return null;

  const modeOffset = mapOffset + mapLength + 8;
  const modeIndex = payload.length >= modeOffset + 2 ? payload.readUInt16LE(modeOffset) : null;
  return {
    mapId,
    modeIndex: Number.isInteger(modeIndex) && modeIndex < modeNames.length ? modeIndex : null,
    modeName: Number.isInteger(modeIndex) && modeIndex < modeNames.length ? modeNames[modeIndex] : null,
    source,
  };
}

export function readNetworkAssignment(row) {
  const payload = payloadFor(row);
  if (row?.message === 'JoinResponse') {
    const assignment = assignmentFromPayload(payload, 18, 'join response');
    if (assignment && payload.length >= 2) assignment.roundNumber = payload.readUInt16LE(payload.length - 2);
    return assignment;
  }
  if (row?.message !== 'MapAssigned') return null;
  const assignment = assignmentFromPayload(payload, 5, 'network round assignment');
  if (assignment) {
    const modeOffset = 7 + payload.readUInt16LE(5) + 8;
    if (payload.length >= modeOffset + 4) assignment.roundNumber = payload.readUInt16LE(modeOffset + 2);
    return assignment;
  }
  if (!payload || payload.length < 21) return null;

  const mapLength = payload.readUInt16LE(5);
  const modeOffset = 7 + mapLength + 8;
  if (payload.length < modeOffset + 4) return null;
  const modeIndex = payload.readUInt16LE(modeOffset);
  return {
    mapId: null,
    modeIndex: Number.isInteger(modeIndex) && modeIndex < modeNames.length ? modeIndex : null,
    modeName: Number.isInteger(modeIndex) && modeIndex < modeNames.length ? modeNames[modeIndex] : null,
    roundNumber: payload.readUInt16LE(modeOffset + 2),
    source: 'network round assignment',
  };
}
