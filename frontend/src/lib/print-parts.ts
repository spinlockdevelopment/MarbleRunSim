export const lanes: Record<string, number[][]> = {
  Curve: [
    [0, 2],
    [4, 5]
  ],
  Cross: [
    [0, 3],
    [1, 4]
  ],
  ThreeWay: [
    [0, 3],
    [1, 3],
    [5, 3]
  ],
  TwoWay: [
    [0, 2],
    [0, 4]
  ],
  DoubleSmallCurve: [
    [0, 5],
    [1, 4],
    [2, 3]
  ],
  TripleSmallCurve: [
    [0, 5],
    [1, 2],
    [3, 4]
  ],
  DoubleBigCurve: [
    [1, 5],
    [2, 4]
  ],
  CurveCrossing: [
    [0, 5],
    [1, 3],
    [2, 4]
  ],
  StraightCurveCrossing: [
    [0, 3],
    [2, 4]
  ],
  MultiJunction: [
    [0, 3],
    [1, 4],
    [2, 5]
  ]
};
export const rails: Record<string, number> = {
  StraightSmall: 60,
  StraightMedium: 120,
  StraightLarge: 180
};
export const boards: Record<string, string> = {
  BaseLayer: 'BaseLayer',
  SmallClearLayer: 'SmallLayer',
  LargeClearLayer: 'LargeLayer'
};
export const frames: Record<string, number[]> = {
  BasicClosed: [0, 2, 4],
  BasicOpen: [0, 1, 2, 3, 4, 5],
  BasicStraight: [0, 3]
};
export const inserts: Record<string, number[]> = {
  GoalBasin: [0, 2, 4],
  Catch: [0],
  Drop: [0],
  TwoEntranceFunnel: [0, 3],
  ThreeEntranceFunnel: [0, 2, 4]
};
export const prototypes = [
  'Stacker',
  'StackerSmall',
  ...Object.keys(lanes),
  ...Object.keys(rails),
  ...Object.keys(boards),
  ...Object.keys(frames),
  ...Object.keys(inserts)
];
