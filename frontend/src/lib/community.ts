import { customKey } from './custom';

// Only unchanged releases with physical print evidence and redistribution terms.
function release(
  thing: number,
  author: string,
  title: string,
  notes: string,
  license:
    'CC BY-NC-SA 4.0' | 'CC BY-NC 4.0' | 'CC BY 4.0' | 'CC BY 3.0' | 'CC BY-SA 3.0' = 'CC BY 4.0'
) {
  return {
    author,
    title,
    notes,
    source: 'https://www.thingiverse.com/thing:' + thing,
    archive: 'https://archive.org/details/thingiverse-' + thing,
    license,
    terms:
      'https://creativecommons.org/licenses/' +
      license.slice(3).toLowerCase().replace(' ', '/') +
      '/',
    noncommercial: license.includes('-NC'),
    thing
  };
}
const figo = release(
  4412568,
  'Figo Smith (Figo)',
  'Gravitrax compatible Spacers',
  'Creator photo of open-frame prints. No supports.'
);
const straight = release(
  4861645,
  'Simon Reiff (first_base)',
  'GraviTrax compatible Rails',
  'Creator photographs show a printed rail and an assembled track. Remove the small beam support. Verify clearance before use.'
);
const bridge = release(
  4889116,
  'Michele L. (lmic)',
  'Gravitrax compatible flex bridge',
  'Creator photos show the assembled print. Use 0.2 mm layers and supports. Fit the ring to the base, then three links and one end hook. Sand joints as needed. Preview touching shells and verify the span and deployment.'
);
const starter = release(
  4328999,
  'Jelle Oostmeijer (Oostmeijer)',
  'Marble track - 6 balls starter (or 12)',
  'Creator demonstrated the 8×3 mm magnetic version. Releases all six balls together. Requires the matching six-exit tile and magnets. Check timing and clearance. Keep loose magnets away from children.',
  'CC BY-NC 4.0'
);
const starterTile = release(
  4237515,
  starter.author,
  'Marble track - basic tile',
  'Matching six-exit base for the magnetic starter.',
  'CC BY-NC 4.0'
);
const entries = [
  ['Bridge', 'Base', bridge],
  ['Spinner', 'starter_6_-_8x3_-_base_v11', starter],
  [
    'StackerSmall',
    'height_tile_5mm_with_hole',
    release(
      5575872,
      'Matt Esquivel (PlatinumDalek)',
      'Gravitrax 5mm base height tile',
      'Creator photos show a 5 mm rise under a spiral and trampoline. Open center. Preview the tab edges in the slicer for seams.',
      'CC BY-NC-SA 4.0'
    )
  ],

  [
    'Curve',
    'Base-Curved_v14',
    release(
      2738494,
      'Rainer Unsinn (rainerunsinn)',
      'GraviTrax compatible track bases',
      'Creator photo shows both turns printed. The original STL is Y-up. Orient the grooves upwards, keep all seven touching shells together and preview the sliced layers.',
      'CC BY 3.0'
    )
  ],
  ['StraightSmall', 'Rail_73mm', straight],
  ['StraightMedium', 'Rail_133mm', straight],
  ['StraightLarge', 'Rail_193mm', straight],
  [
    'Cannon',
    'Gravitrax_Magnetkatapult',
    release(
      3305825,
      'Dennis Mohn (ferofox)',
      'Gravitrax compatible Gauss Cannon',
      'Creator photos show the printed housing. Original round-magnet version. Hardware required. Keep loose magnets away from children.',
      'CC BY-SA 3.0'
    )
  ],
  [
    'Stacker',
    'Gravitrax_Spacer_10mm',
    release(
      4713879,
      'Tom Haukap (thaukap)',
      'Gravitrax, Spacer, 10mm',
      'Creator reports fit with original parts on a CR-6 SE. Print top down, 0.2 mm layers, 50 mm/s.'
    )
  ],
  [
    'Balcony',
    'Gravitrax_Balcony',
    release(
      5189174,
      'Ivo Bjelčevič (Acipenser)',
      'GraviTrax Balcony (Horizontal/Holder Piece)',
      'Creator photos show the printed holder installed. PLA, cooling on, 50 mm/s.'
    )
  ],
  [
    'GoalRail',
    'GFinishV2',
    release(
      3982966,
      'Bas van Ditzhuijzen (BasD)',
      'Gravitrax finish track',
      'Creator shows a printed replacement. V2 revises connector size. Photo version unspecified.'
    )
  ],
  [
    customKey('Low filament tower', '2')!,
    'Spacer_20mm_V2',
    release(
      3330318,
      'Dennis Mohn (ferofox)',
      'Gravitrax compatible Spacer Tiles',
      'Creator shows printed spacers stacked. Print upside down without supports.',
      'CC BY-SA 3.0'
    )
  ],
  ...[3, 5, 10].map(
    (h) => [customKey('Low filament tower', String(h))!, 'Figo_' + h + '0mm', figo] as const
  )
] as const;
function component(info: ReturnType<typeof release>, file: string, copies = 1) {
  return { ...info, file: '/prints/' + info.thing + '/' + file + '.stl', copies };
}
const extras: Record<string, ReturnType<typeof component>[]> = {
  Bridge: [
    component(bridge, 'Anello_per_base'),
    component(bridge, 'Elemento_ponte_1-3', 3),
    component(bridge, 'Elemento_aggancio_4')
  ],
  Spinner: [
    component(starter, 'starter_6_-_8x3_-_bottom_v11'),
    component(starter, 'starter_6_-_8x3_-_releaser_v11'),
    component(starterTile, 'base_element_v30')
  ]
};
export const community = new Map(
  entries.map(([id, file, info]) => {
    const first = component(info, file);
    return [id, { ...first, components: [first, ...(extras[id] ?? [])] }] as const;
  })
);
export const communityTowers = [...community.keys()].filter((id) => id.startsWith('Custom_'));
