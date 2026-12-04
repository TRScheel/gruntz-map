export const mapIconGroups = [
  {
    title: 'Doors and barriers',
    features: [
      { label: 'Closed door', color: 'door', options: [['door_front', 'Door'], ['sensor_door', 'Door panel'], ['lock', 'Lock']] },
      { label: 'Open door', color: 'openDoor', options: [['meeting_room', 'Open door'], ['login', 'Entry arrow'], ['lock_open', 'Open lock']] },
      { label: 'Double door', color: 'door', span: 2, options: [['door_sliding', 'Sliding panels'], ['pause', 'Two leaves'], ['unfold_more', 'Split arrows']] },
      { label: 'Window', color: 'window', options: [['window', 'Window panes'], ['crop_square', 'Square frame'], ['grid_on', 'Grid']] },
      { label: 'Fence or gate', color: 'wall', options: [['fence', 'Fence'], ['grid_3x3', 'Mesh'], ['view_week', 'Vertical bars']] },
    ],
  },
  {
    title: 'Movement and controls',
    features: [
      { label: 'Ladder', color: 'stairs', options: [['ladder-mark', 'Rungs'], ['swap_vert', 'Up and down arrows'], ['LD', 'Letter mark']] },
      { label: 'Stairs', color: 'stairs', options: [['stairs', 'Steps'], ['trending_up', 'Rising arrow'], ['ST', 'Letter mark']] },
      { label: 'Ramp', color: 'stairs', options: [['signal_cellular_4_bar', 'Slope'], ['north_east', 'Diagonal arrow'], ['RP', 'Letter mark']] },
      { label: 'Elevator', color: 'platform', options: [['elevator', 'Elevator car'], ['unfold_more', 'Up and down chevrons'], ['EL', 'Letter mark']] },
      { label: 'Button or switch', color: 'floor', options: [['radio_button_checked', 'Button'], ['touch_app', 'Press'], ['toggle_on', 'Switch']] },
      { label: 'Platform or catwalk', color: 'platform', options: [['view_stream', 'Deck'], ['linear_scale', 'Walkway'], ['CW', 'Letter mark']] },
      { label: 'Counter', color: 'counter', options: [['table_restaurant', 'Work surface'], ['horizontal_rule', 'Counter edge'], ['CT', 'Letter mark']] },
    ],
  },
  {
    title: 'Locations and services',
    features: [
      { label: 'ATM', color: 'floor', options: [['local_atm', 'Cash machine'], ['payments', 'Banknotes'], ['$', 'Currency mark']] },
      { label: 'Loiter zone', color: 'floor', options: [['crop_free', 'Zone corners'], ['schedule', 'Clock'], ['LZ', 'Letter mark']] },
      { label: 'Base flag', color: 'floor', options: [['flag', 'Flag'], ['outlined_flag', 'Outline flag'], ['place', 'Pin']] },
      { label: 'Spawn', color: 'floor', options: [['add_location_alt', 'Spawn pin'], ['my_location', 'Target'], ['SP', 'Letter mark']] },
      { label: 'Extraction', color: 'floor', options: [['exit_to_app', 'Exit arrow'], ['logout', 'Departure'], ['EX', 'Letter mark']] },
    ],
  },
];

let featureNumber = 0;
for (const group of mapIconGroups) {
  for (const feature of group.features) feature.number = ++featureNumber;
}

export const mapTerrainSwatches = [
  ['Wall', 'wall'], ['Cave wall', 'rock'], ['Road', 'road'], ['Interior floor', 'floor'],
  ['Cave floor', 'dirt'], ['Water', 'water'], ['Lava', 'lava'],
];
