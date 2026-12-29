import { customKey } from './custom';

// Only unchanged releases with physical print evidence and redistribution terms.
function release(thing: number, author: string, title: string, notes: string, shareAlike = false) {
  return {
    author,
    title,
    notes,
    source: 'https://www.thingiverse.com/thing:' + thing,
    archive: 'https://archive.org/details/thingiverse-' + thing,
    license: shareAlike ? 'CC BY-SA 3.0' : 'CC BY 4.0',
    terms: 'https://creativecommons.org/licenses/' + (shareAlike ? 'by-sa/3.0/' : 'by/4.0/'),
    thing
  };
}
const figo = release(
  4412568,
  'Figo Smith (Figo)',
  'Gravitrax compatible Spacers',
  'Creator photo of open-frame prints. No supports.'
);
const entries = [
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
      true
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
