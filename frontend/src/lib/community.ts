import { customKey } from './custom';

// Only unchanged releases with physical print evidence and redistribution terms.
function release(
  thing: number,
  author: string,
  title: string,
  notes: string,
  license: 'CC BY 4.0' | 'CC BY 3.0' | 'CC BY-SA 3.0' = 'CC BY 4.0'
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
      (license === 'CC BY-SA 3.0' ? 'by-sa/3.0/' : license === 'CC BY 3.0' ? 'by/3.0/' : 'by/4.0/'),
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
const entries = [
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
export const community = new Map(
  entries.map(([id, file, info]) => [
    id,
    { ...info, file: '/prints/' + info.thing + '/' + file + '.stl' }
  ])
);
export const communityTowers = [...community.keys()].filter((id) => id.startsWith('Custom_'));
