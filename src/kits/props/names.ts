export const PROP_NAMES = [
  // street
  'street-lamp', 'street-lamp-modern', 'bench', 'trash-bin', 'traffic-light', 'pedestrian-light', 'hydrant', 'bollard', 'bus-stop', 'phone-booth', 'mailbox', 'newspaper-box', 'parking-meter', 'manhole', 'street-sign', 'sign-post', 'bike-rack', 'dumpster', 'trash-bags', 'utility-box', 'subway-entrance', 'puddle-grate', 'awning', 'vending-machine', 'fire-escape', 'ac-unit',
  // bikes & personal
  'bike', 'fixie', 'cargo-bike', 'skateboard', 'umbrella-open', 'umbrella-closed', 'suitcase', 'backpack', 'stroller', 'tote-bag',
  // café & interior
  'cafe-table', 'cafe-chair', 'umbrella', 'planter', 'planter-box', 'aframe-sign', 'espresso-machine', 'grinder', 'coffee-roaster', 'coffee-sack', 'coffee-bag', 'pour-over', 'cup-stack', 'pastry-case', 'counter', 'bar-stool', 'menu-board', 'bookshelf', 'record-player', 'vinyl-crate', 'vinyl-record', 'laptop', 'book-stack', 'sofa', 'armchair', 'stool', 'coffee-table', 'dining-table', 'wood-chair', 'rug', 'pendant-lamp', 'edison-bulb', 'floor-lamp', 'neon-sign', 'picture-frame', 'potted-plant', 'typewriter', 'film-rolls', 'plant-hanging', 'radio', 'fridge', 'candle', 'vase-flowers',
  // market & festival
  'market-stall', 'food-stall', 'food-truck', 'crate', 'crate-fruit', 'barrel', 'barrel-table', 'cooler', 'string-lights', 'paper-lantern', 'tent', 'picnic-table', 'banner', 'flag', 'bunting', 'wok-station', 'grill', 'gas-bottle', 'steamer-basket', 'plastic-stool', 'folding-table', 'ice-display', 'balloons', 'hay-bale', 'portable-toilet', 'generator',
  // stage & music
  'speaker', 'line-array', 'stage-monitor', 'stage-truss', 'stage-light', 'moving-head', 'led-wall', 'mic-stand', 'guitar', 'bass-guitar', 'drum-kit', 'keyboard', 'guitar-amp', 'mixing-desk', 'flight-case', 'cable-coil', 'crowd-barrier',
  // press & protest & emergency
  'podium', 'tripod', 'video-camera', 'tv-light', 'boom-mic', 'press-mic', 'megaphone', 'protest-sign', 'barrier', 'police-barrier', 'cone', 'jersey-barrier', 'fire-hose', 'camera-bag', 'ladder', 'satellite-dish', 'press-table',
  // sports
  'football', 'goal', 'corner-flag', 'water-bottle', 'water-bottle-crate', 'dugout', 'ad-board', 'stadium-seat', 'photographer-stool', 'training-cone', 'scoreboard', 'medical-bag', 'floodlight',
  // wedding & event
  'wedding-arch', 'chiavari-chair', 'round-table', 'wedding-cake', 'champagne-tower', 'bouquet', 'gift-box', 'cocktail-table',
  // wild & camp
  'camp-chair', 'lantern', 'campfire', 'binoculars', 'canoe', 'wooden-sign', 'jerrycan', 'bird-hide',
  'camera-body', 'softbox',
] as const;
export type PropName = typeof PROP_NAMES[number];
