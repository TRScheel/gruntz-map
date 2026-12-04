export const mapIconGroups = [
  {
    title: 'Doors and gates',
    features: [
      { id: 'airlock', label: 'Unlocked airlock', access: 'unlocked', options: [['door_front', 'Door'], ['meeting_room', 'Doorway'], ['login', 'Entry arrow']] },
      { id: 'unknown', label: 'Door with uncertain access', access: 'unknown', options: [['question_mark', 'Question mark'], ['help_outline', 'Circled question mark'], ['DR', 'Letter mark']] },
      { id: 'locked', label: 'Locked or welded door', access: 'locked', options: [['lock', 'Lock'], ['block', 'Blocked'], ['build', 'Tool mark']] },
      { id: 'double', label: 'Double airlock', access: 'unlocked', span: 2, options: [['door_sliding', 'Sliding panels'], ['pause', 'Two leaves'], ['view_week', 'Paired panels']] },
      { id: 'hatch', label: 'Dropship side hatch', access: 'unlocked', rows: 2, options: [['sensor_door', 'Hatch panel'], ['crop_square', 'Hatch outline'], ['HT', 'Letter mark']] },
      { id: 'cargo', label: 'Cargo or blast door', access: 'unlocked', span: 3, options: [['view_week', 'Bulkhead panels'], ['vertical_align_center', 'Closing panels'], ['BD', 'Letter mark']] },
      { id: 'shutter', label: 'Controlled shutter', access: 'controlled', options: [['view_stream', 'Shutter slats'], ['settings_remote', 'Remote control'], ['SH', 'Letter mark']] },
      { id: 'gate', label: 'Wide controlled gate (5 × 1 example)', access: 'controlled', span: 5, options: [['gate-bar', 'Gate bar with end posts'], ['gate-segments', 'One segment per tile'], ['settings_remote', 'Centered remote-control symbol']] },
      { id: 'fence', label: 'Fence gate', access: 'unknown', options: [['fence', 'Fence gate'], ['grid_3x3', 'Mesh'], ['FG', 'Letter mark']] },
      { id: 'inflatable', label: 'Inflatable door', access: 'unlocked', options: [['inbox', 'Inset panel'], ['crop_square', 'Lightweight frame'], ['ID', 'Letter mark']] },
      { id: 'elevatorDoor', label: 'Elevator doors', access: 'controlled', span: 2, options: [['door_sliding', 'Center-opening panels'], ['compare_arrows', 'Opposing arrows'], ['ED', 'Letter mark']] },
    ],
  },
  {
    title: 'Between floors',
    features: [
      { id: 'stairs', label: 'Stairs', color: 'stairs', options: [['stairs', 'Steps'], ['trending_up', 'Rising arrow'], ['ST', 'Letter mark']] },
      { id: 'ladder', label: 'Ladder', color: 'ladder', options: [['ladder-mark', 'Rungs'], ['swap_vert', 'Up and down arrows'], ['LD', 'Letter mark']] },
      { id: 'elevator', label: 'Elevator', color: 'elevator', options: [['elevator', 'Elevator car'], ['unfold_more', 'Up and down chevrons'], ['EL', 'Letter mark']] },
      {
        id: 'manhole',
        label: 'Covered manhole ladder',
        color: 'manhole',
        options: [
          ['crowbar', 'Ladder + crowbar'],
          ['manhole-cover', 'Ladder + manhole cover'],
          ['sewer-grate', 'Ladder + sewer grate'],
        ],
      },
    ],
  },
  {
    title: 'Hazards',
    features: [
      {
        id: 'hazard-low', label: 'Low hazard', hazardLetter: 'L',
        options: [['circle-badge', 'Circle with L'], ['remove', 'One bar'], ['info', 'Information circle']],
      },
      {
        id: 'hazard-medium', label: 'Medium hazard', hazardLetter: 'M',
        options: [['diamond-badge', 'Diamond with M'], ['drag_handle', 'Two bars'], ['local_fire_department', 'Flame']],
      },
      {
        id: 'hazard-high', label: 'High hazard', hazardLetter: 'H',
        options: [['triangle-badge', 'Triangle with H'], ['menu', 'Three bars'], ['crisis_alert', 'Burst alert']],
      },
    ],
  },
];

let featureNumber = 0;
for (const group of mapIconGroups) {
  for (const feature of group.features) feature.number = ++featureNumber;
}

export const recommendedMapIcons = Object.fromEntries(mapIconGroups.flatMap(({ features }) => (
  features.map(({ id, options }) => [id, options[0][0]])
)));
