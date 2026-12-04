export const mapIconGroups = [
  {
    title: 'Doors and gates',
    features: [
      { label: 'Unlocked airlock', access: 'unlocked', options: [['door_front', 'Door'], ['meeting_room', 'Doorway'], ['login', 'Entry arrow']] },
      { label: 'Door with uncertain access', access: 'unknown', options: [['question_mark', 'Question mark'], ['help_outline', 'Circled question mark'], ['DR', 'Letter mark']] },
      { label: 'Locked or welded door', access: 'locked', options: [['lock', 'Lock'], ['block', 'Blocked'], ['build', 'Tool mark']] },
      { label: 'Double airlock', access: 'unlocked', span: 2, options: [['door_sliding', 'Sliding panels'], ['pause', 'Two leaves'], ['view_week', 'Paired panels']] },
      { label: 'Dropship side hatch', access: 'unlocked', rows: 2, options: [['sensor_door', 'Hatch panel'], ['crop_square', 'Hatch outline'], ['HT', 'Letter mark']] },
      { label: 'Cargo or blast door', access: 'unlocked', span: 3, options: [['view_week', 'Bulkhead panels'], ['vertical_align_center', 'Closing panels'], ['BD', 'Letter mark']] },
      { label: 'Controlled shutter', access: 'controlled', options: [['view_stream', 'Shutter slats'], ['settings_remote', 'Remote control'], ['SH', 'Letter mark']] },
      { label: 'Wide controlled gate (5 × 1 example)', access: 'controlled', span: 5, options: [['gate-bar', 'Gate bar with end posts'], ['gate-segments', 'One segment per tile'], ['settings_remote', 'Centered remote-control symbol']] },
      { label: 'Fence gate', access: 'unknown', options: [['fence', 'Fence gate'], ['grid_3x3', 'Mesh'], ['FG', 'Letter mark']] },
      { label: 'Inflatable door', access: 'unlocked', options: [['inbox', 'Inset panel'], ['crop_square', 'Lightweight frame'], ['ID', 'Letter mark']] },
      { label: 'Elevator doors', access: 'controlled', span: 2, options: [['door_sliding', 'Center-opening panels'], ['compare_arrows', 'Opposing arrows'], ['ED', 'Letter mark']] },
    ],
  },
  {
    title: 'Between floors',
    features: [
      { label: 'Stairs', color: 'stairs', options: [['stairs', 'Steps'], ['trending_up', 'Rising arrow'], ['ST', 'Letter mark']] },
      { label: 'Ladder', color: 'ladder', options: [['ladder-mark', 'Rungs'], ['swap_vert', 'Up and down arrows'], ['LD', 'Letter mark']] },
      { label: 'Elevator', color: 'platform', options: [['elevator', 'Elevator car'], ['unfold_more', 'Up and down chevrons'], ['EL', 'Letter mark']] },
    ],
  },
];

let featureNumber = 0;
for (const group of mapIconGroups) {
  for (const feature of group.features) feature.number = ++featureNumber;
}
