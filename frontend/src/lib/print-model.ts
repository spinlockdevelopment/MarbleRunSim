import { BufferGeometry, Float32BufferAttribute, Mesh, ExtrudeGeometry, Shape } from 'three';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { layerCells, sideDirection, type Vec3 } from './scene/geometry';
import { lanes, rails, boards, frames, inserts } from './print-parts';
import { parseCustom } from './custom';

// Original prototype geometry, in mm. These are separate from the open-bottom
// display meshes. Keep connectors and stack pitch common to every model.
const pitch = 10,
  // Haukap 4713879. hex() takes the apothem, half the across-flats width.
  seat = 2.8,
  plug = 29.5 / 2,
  socket = 29.8 / 2;

function hex(flat: number, z: number, divisions = 1): Vec3[] {
  const r = (flat * 2) / Math.sqrt(3);
  const corners = Array.from({ length: 6 }, (_, i) => [
    r * Math.cos((i * Math.PI) / 3),
    r * Math.sin((i * Math.PI) / 3)
  ]);
  return Array.from({ length: 6 * divisions }, (_, i) => {
    const k = Math.floor(i / divisions),
      t = (i % divisions) / divisions,
      a = corners[k],
      b = corners[(k + 1) % 6];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z];
  });
}
function join(points: number[], a: Vec3[], b: Vec3[]) {
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length;
    points.push(...a[i], ...a[j], ...b[j], ...a[i], ...b[j], ...b[i]);
  }
}
function geometry(points: number[]) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(points, 3));
  return g;
}
function stack(units: number) {
  const shoulder = units > 1 ? 2.7 : seat;
  const top = shoulder + (units === 1 ? 9.8 : units * pitch);
  // Hollow wall, with a shoulder and a recessed hex socket at the top.
  const profile = [
    [plug, 0],
    [plug, shoulder],
    [23, shoulder],
    [23, top],
    [socket, top],
    [socket, top - 3.2],
    [13, top - 3.2],
    [13, 0]
  ];
  const rings = profile.map(([r, z]) => hex(r, z));
  const points: number[] = [];
  rings.forEach((a, i) => join(points, a, rings[(i + 1) % rings.length]));
  return geometry(points);
}
function tile(routes: number[][]) {
  const edge = 29.8;
  const paths = routes.map(([a, b]) => {
    const [x, y] = sideDirection(a),
      [u, v] = sideDirection(b);
    const d = 1 + x * u + y * v;
    if (d < 0.001) return (p: number, q: number) => Math.abs(p * y - q * x);
    const cx = (edge * (x + u)) / d,
      cy = (edge * (y + v)) / d,
      r = Math.hypot(cx - edge * x, cy - edge * y);
    return (p: number, q: number) => Math.abs(Math.hypot(p - cx, q - cy) - r);
  });
  const surface = (x: number, y: number) => {
    const distance = Math.min(...paths.map((f) => f(x, y)));
    return seat + pitch - Math.sqrt(Math.max(0, 7.3 ** 2 - distance ** 2));
  };
  const points: number[] = [];
  const n = 36;
  let prev = hex(plug, 0, n);
  for (let i = 0; i < prev.length; i++)
    points.push(0, 0, 0, ...prev[(i + 1) % prev.length], ...prev[i]);
  for (const next of [hex(plug, seat, n), hex(edge, seat, n)]) {
    join(points, prev, next);
    prev = next;
  }
  for (let step = n; step > 0; step--) {
    const next = hex((edge * step) / n, 0, n);
    for (const p of next) p[2] = surface(p[0], p[1]);
    join(points, prev, next);
    prev = next;
  }
  for (let i = 0; i < prev.length; i++)
    points.push(...prev[i], ...prev[(i + 1) % prev.length], 0, 0, surface(0, 0));
  return geometry(points);
}
// Matched frames and round inserts share a 19 mm pocket. The two
// funnels are full tiles, with a continuous bore down to the layer below.
function radial(id: string, openings: number[], frame: boolean) {
  const points: number[] = [];
  const funnel = id.endsWith('Funnel');
  const drop = funnel || id === 'Drop';
  const n = 24;
  const directions = openings.map(sideDirection);
  const shape = (r: number, z: number, round = false): Vec3[] => {
    const ring = hex(r, z, n);
    if (round)
      for (const p of ring) {
        const f = r / Math.hypot(p[0], p[1]);
        p[0] *= f;
        p[1] *= f;
      }
    return ring;
  };
  const groove = (x: number, y: number) => {
    const distance = Math.min(
      ...directions.map(([a, b]) => (x * a + y * b > 0 ? Math.abs(x * b - y * a) : Infinity))
    );
    return seat + pitch - Math.sqrt(Math.max(0, 7.3 ** 2 - distance ** 2));
  };
  const foot = frame || funnel;
  const outer = foot ? 29.8 : 18.75;
  let prev = shape(foot ? plug : outer, 0, !foot);
  const bottom = prev;
  if (foot)
    for (const ring of [shape(plug, seat), shape(outer, seat)]) {
      join(points, prev, ring);
      prev = ring;
    }
  const inner = frame ? 19 : drop ? 8 : 0;
  const steps = frame ? 1 : 28;
  for (let i = 0; i <= (inner ? steps : steps - 1); i++) {
    const t = i / steps;
    const ring = shape(outer, 0, !foot);
    for (const p of ring) {
      const factor = 1 - t + (t * inner) / Math.hypot(p[0], p[1]);
      const x = (p[0] *= factor),
        y = (p[1] *= factor);
      const r = Math.hypot(x, y);
      let h = groove(x, y);
      if (!frame) {
        const bowl =
          id === 'Catch'
            ? 5.7 + y * 0.055 + (r / 15) ** 4 * 3
            : drop
              ? seat + 0.9 + (r - 8) * (funnel ? 0.13 : 0.16)
              : 3.1 + 8 * (r / 18.75) ** 4;
        h = Math.min(h, bowl) - (foot ? 0 : seat);
      }
      p[2] = h;
    }
    join(points, prev, ring);
    prev = ring;
  }
  if (!inner) {
    for (let i = 0; i < prev.length; i++) {
      const j = (i + 1) % prev.length;
      points.push(
        ...prev[i],
        ...prev[j],
        0,
        0,
        id === 'Catch' ? 3.7 : 1.1,
        0,
        0,
        0,
        ...bottom[j],
        ...bottom[i]
      );
    }
  } else {
    if (frame) {
      const shelf = shape(19, seat + 0.6, true);
      join(points, prev, shelf);
      prev = shelf;
      if (id === 'BasicClosed') {
        for (let i = 0; i < prev.length; i++) {
          const j = (i + 1) % prev.length;
          points.push(
            ...prev[i],
            ...prev[j],
            0,
            0,
            seat + 0.6,
            0,
            0,
            0,
            ...bottom[j],
            ...bottom[i]
          );
        }
        return geometry(points);
      }
      const lip = shape(13, seat + 0.6, true);
      join(points, prev, lip);
      prev = lip;
    }
    const bore = shape(frame ? 13 : inner, 0, true);
    join(points, prev, bore);
    join(points, bore, bottom);
  }
  return geometry(points);
}
function rail(length: number) {
  const shape = new Shape();
  shape.moveTo(-9, 0);
  shape.lineTo(9, 0);
  shape.lineTo(9, 9);
  for (let i = 0; i <= 32; i++) {
    const a = (i * Math.PI) / 32;
    shape.lineTo(7.3 * Math.cos(a), 9 - 7.3 * Math.sin(a));
  }
  shape.lineTo(-9, 9);
  return new ExtrudeGeometry(shape, { depth: length, bevelEnabled: false }).rotateX(Math.PI / 2);
}
function board(kind: string) {
  // Cancel internal edges of adjoining hexagons on an integer lattice.
  const outline = new Map<string, number[]>();
  const key = (p: number[]) => p.join(',');
  const points: number[] = [];
  const xyz = (x: number, y: number, z: number): Vec3 => [x * 10 * Math.sqrt(3), y * 30, z];
  for (const [q, r] of layerCells(kind, [0, 0], new Set()).cells) {
    const x = 3 * q,
      y = 2 * r + q;
    const corners = [
      [2, 0],
      [1, 1],
      [-1, 1],
      [-2, 0],
      [-1, -1],
      [1, -1]
    ].map(([a, b]) => [x + a, y + b]);
    for (let i = 0; i < 6; i++) {
      const a = corners[i],
        b = corners[(i + 1) % 6],
        reverse = key([...b, ...a]);
      if (!outline.delete(reverse)) outline.set(key([...a, ...b]), [...a, ...b]);
    }
    const inside = (z: number) =>
      hex(socket, z).map(([a, b]) => [x * 10 * Math.sqrt(3) + a, y * 30 + b, z] as Vec3);
    const outside = (z: number) => corners.map(([a, b]) => xyz(a, b, z));
    join(points, inside(0), outside(0));
    join(points, outside(3), inside(3));
    join(points, inside(3), inside(0));
  }
  for (const [x, y, a, b] of outline.values()) {
    points.push(
      ...xyz(x, y, 0),
      ...xyz(a, b, 0),
      ...xyz(a, b, 3),
      ...xyz(x, y, 0),
      ...xyz(a, b, 3),
      ...xyz(x, y, 3)
    );
  }
  return geometry(points);
}
export function prototypeSTL(id: string) {
  const height = parseCustom(id)?.height;
  let g: BufferGeometry;
  if (height || id === 'Stacker' || id === 'StackerSmall')
    g = stack(height || (id === 'Stacker' ? 1 : 0.5));
  else if (Object.hasOwn(lanes, id)) g = tile(lanes[id]);
  else if (Object.hasOwn(frames, id)) g = radial(id, frames[id], true);
  else if (Object.hasOwn(inserts, id)) g = radial(id, inserts[id], false);
  else if (Object.hasOwn(rails, id)) g = rail(rails[id]);
  else if (Object.hasOwn(boards, id)) g = board(boards[id]);
  else throw Error('No print model');
  const mesh = new Mesh(g);
  const file = new STLExporter().parse(mesh, { binary: true });
  g.dispose();
  if (!Array.isArray(mesh.material)) mesh.material.dispose();
  return new Uint8Array(file.buffer as ArrayBuffer);
}
