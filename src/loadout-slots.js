export const loadoutSlotGroups = [
  { title: 'Head and face', icon: 'face', slots: [
    { id: 'head', label: 'Head', fits: 'Head' },
    { id: 'eyes', label: 'Eyes', fits: 'Eyes' },
    { id: 'mask', label: 'Mask', fits: 'Mask' },
    { id: 'leftEar', label: 'Left ear', fits: 'Ear', gameSlot: 'EarLeft' },
    { id: 'rightEar', label: 'Right ear', fits: 'Ear', gameSlot: 'EarRight' },
  ] },
  { title: 'Clothing', icon: 'checkroom', slots: [
    { id: 'uniform', label: 'Uniform', fits: 'Uniform' },
    { id: 'suit', label: 'Outerwear', fits: 'Suit' },
    { id: 'gloves', label: 'Gloves', fits: 'Gloves' },
    { id: 'shoes', label: 'Footwear', fits: 'Shoes' },
    { id: 'accessory', label: 'Uniform accessory', fits: 'Accessory' },
    { id: 'id', label: 'ID', fits: 'Id' },
  ] },
  { title: 'Carry', icon: 'inventory_2', slots: [
    { id: 'back', label: 'Back', fits: 'Back' },
    { id: 'belt', label: 'Belt', fits: 'Belt' },
    { id: 'suitStorage', label: 'Suit storage', fits: 'SuitStorage' },
    { id: 'leftPocket', label: 'Left pouch', fits: 'Pocket', gameSlot: 'PocketLeft' },
    { id: 'rightPocket', label: 'Right pouch', fits: 'Pocket', gameSlot: 'PocketRight' },
    { id: 'leftHand', label: 'Left hand', fits: 'Hand', gameSlot: 'LeftHand' },
    { id: 'rightHand', label: 'Right hand', fits: 'Hand', gameSlot: 'RightHand' },
  ] },
];

export const loadoutSlots = loadoutSlotGroups.flatMap(({ slots }) => slots);
