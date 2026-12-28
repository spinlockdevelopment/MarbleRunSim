import R from '@dimforge/rapier3d-compat';
import {
  MARBLE_RADIUS as r,
  arcPoints,
  cellCentre,
  exitPoint,
  grooveHeight,
  sideDirection,
  worldSide,
  layerCells,
  levelHeight,
  type Vec3
} from './geometry';
import type { Scene } from './types';
import type { Trace } from './replay';

type Ball = { body: R.RigidBody; trace: Trace; done: boolean; still: number };
type Channel = (w: R.World, path: Vec3[]) => R.Collider;
const floor = (s: Scene, i: number): Vec3 => {
  const t = s.tiles[i],
    [x, z] = cellCentre(t.cell);
  return [x, grooveHeight(s, t), z];
};
function roll(body: R.RigidBody, side: number, v: number) {
  const [dx, dz] = sideDirection(side);
  body.setLinvel({ x: v * dx, y: 0, z: v * dz }, true);
  body.setAngvel({ x: (v * dz) / r, y: 0, z: (-v * dx) / r }, true);
}

// Each clear plate occupies a separate height band. Its openings and the
// bore through a drop stack stay clear all the way to the receiving tile.
export function supports(w: R.World, s: Scene) {
  const column = (cell: [number, number], lo: number, hi: number) => {
    if (hi <= lo) return;
    const [x, z] = cellCentre(cell),
      h = levelHeight(hi - lo) / 2;
    w.createCollider(R.ColliderDesc.cylinder(h, 1.72).setTranslation(x, levelHeight(lo) + h, z));
  };
  for (const p of s.pillars) column(p.cell, p.lower, p.upper);
  for (const t of s.tiles) column(t.cell, t.level - t.stackers, t.level);
  for (const l of s.layers) {
    if (!['LargeLayer', 'SmallLayer'].includes(l.kind)) continue;
    const mid = levelHeight((l.lower + l.upper) / 2),
      half = levelHeight(l.upper - l.lower) / 2;
    for (const [q, v] of layerCells(l.kind, l.cell, new Set()).cells) {
      const [x, z] = cellCentre([l.cell[0] + q, l.cell[1] + v]);
      // Six narrow ribs form the hexagonal aperture.
      for (let i = 0; i < 6; i++) {
        const [dx, dz] = sideDirection(i),
          angle = (-i * Math.PI) / 6;
        w.createCollider(
          R.ColliderDesc.cuboid(1.25, half, 0.19)
            .setTranslation(x + 1.97 * dx, mid, z + 1.97 * dz)
            .setRotation({ x: 0, y: Math.sin(angle), z: 0, w: Math.cos(angle) })
        );
      }
    }
  }
}

export function mechanisms(w: R.World, s: Scene, channel: Channel) {
  const actions: ((b: Ball, time: number) => void)[] = [];
  s.tiles.forEach((tile, index) => {
    const kind = tile.kind;
    const c = floor(s, index),
      [cx, y, cz] = c;
    const side = (local: number) => worldSide(local, tile.rotation);
    const port = (local: number) => exitPoint(tile.cell, side(local), y);
    const point = (local: number, d: number): Vec3 => {
      const [dx, dz] = sideDirection(side(local));
      return [cx + dx * d, y + r, cz + dz * d];
    };
    if (['SwitchLeft', 'SwitchRight', 'TwoWay', 'Threeway'].includes(kind)) {
      const merge = kind === 'Threeway',
        common = merge ? 3 : 0;
      const branches = merge ? [0, 1, 5] : [2, 4];
      const gates = branches.map((k) => channel(w, arcPoints(port(common), port(k), c, 32)));
      let next = kind === 'SwitchLeft' ? 1 : 0;
      let active = -1;
      function select(n: number) {
        if (n === active) return;
        gates.forEach((g, i) => g.setEnabled(i === n));
        active = n;
      }
      select(next);
      let occupant: Ball | undefined;
      actions.push((b, time) => {
        const { x, y: h, z } = b.body.translation();
        const d = Math.hypot(x - cx, z - cz);
        if (occupant === b) {
          if (d > 2.38 || Math.abs(h - y - r) > 0.7) occupant = undefined;
          return;
        }
        if (occupant || d > 2.34 || d < 1.85 || Math.abs(h - y - r) > 0.45) return;
        const v = b.body.linvel();
        if ((x - cx) * v.x + (z - cz) * v.z >= 0) return;
        const inlet = [common, ...branches].find((k) => {
          const [u, , v] = port(k);
          return Math.hypot(x - u, z - v) < 0.38;
        });
        if (inlet === undefined) return;
        occupant = b;
        const choice = inlet === common ? next : branches.indexOf(inlet);
        select(choice);
        if (!merge && inlet === common) next = 1 - next;
        b.trace.events.push({
          kind: merge ? 'merge' : 'switch',
          time,
          tile: index,
          side: side(inlet === common ? branches[choice] : common)
        });
      });
    } else if (kind === 'Drop' || kind === 'Spiral') {
      // A funnel dissipates lateral momentum. Once in the throat the sphere
      // falls under gravity until it actually reaches the catch below.
      for (const e of s.exits[kind]) {
        const [dx, dz] = sideDirection(side(e.side));
        channel(w, [port(e.side), [cx + dx * 0.8, y, cz + dz * 0.8]]);
      }
      const inside = new Set<Ball>();
      actions.push((b, time) => {
        const { x, y: h, z } = b.body.translation();
        if (inside.has(b) || Math.hypot(x - cx, z - cz) > 0.75 || Math.abs(h - y - r) > 0.36)
          return;
        inside.add(b);
        b.trace.events.push({ kind: 'drop', time, tile: index });
        b.body.setTranslation({ x: cx, y: h, z: cz }, true);
        b.body.setLinvel({ x: 0, y: Math.min(0, b.body.linvel().y), z: 0 }, true);
        b.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      });
    } else if (kind === 'Catch') {
      channel(w, [c, port(0)]);
      actions.push((b, time) => {
        const { x, y: h, z } = b.body.translation(),
          v = b.body.linvel();
        if (Math.hypot(x - cx, z - cz) > 0.55 || h > y + r + 0.14 || h < y + r || v.y >= -1) return;
        b.body.setTranslation({ x: cx, y: y + r + 0.002, z: cz }, true);
        roll(b.body, side(0), -v.y * 0.65);
        b.trace.events.push({ kind: 'catch', time, tile: index });
      });
    } else if (kind === 'Cannon') {
      channel(w, [port(0), port(3)]);
      const spacer = point(3, 0.72),
        load = point(3, 1.57);
      w.createCollider(R.ColliderDesc.ball(r).setTranslation(...spacer));
      const projectile = w.createRigidBody(
        R.RigidBodyDesc.fixed()
          .setTranslation(...load)
          .setLinearDamping(0.12)
          .setAngularDamping(0.08)
          .setCcdEnabled(true)
      );
      w.createCollider(
        R.ColliderDesc.ball(r).setMass(0.016).setFriction(0.24).setRestitution(0.12),
        projectile
      );
      let armed = true;
      actions.push((b, time) => {
        const { x, y: h, z } = b.body.translation(),
          [dx, dz] = sideDirection(side(0));
        const along = (x - cx) * dx + (z - cz) * dz;
        if (
          along < 0.3 ||
          along > 1.65 ||
          Math.abs(h - y - r) > 0.4 ||
          Math.abs((x - cx) * dz - (z - cz) * dx) > 0.35
        )
          return;
        const v = b.body.linvel(),
          approach = -dx * v.x - dz * v.z;
        if (approach <= 0) return;
        if (!armed) {
          if (along < 1.57) {
            b.trace.result = 'spent';
            b.trace.events.push({ kind: 'spent', time, tile: index });
            b.done = true;
            b.body.setEnabled(false);
          }
          return;
        }
        if (along > 0.76) {
          const dv = (816 * w.timestep) / (along * along);
          b.body.setLinvel({ x: v.x - dx * dv, y: v.y, z: v.z - dz * dv }, true);
          return;
        }
        armed = false;
        const captured = point(0, 0.72);
        b.trace.events.push({ kind: 'cannon', time, tile: index });
        b.body.setBodyType(R.RigidBodyType.Fixed, true);
        b.body.setTranslation({ x: captured[0], y: captured[1], z: captured[2] }, true);
        // Launch the outer steel ball. The spacer and the incoming marble stay.
        b.body = projectile;
        projectile.setBodyType(R.RigidBodyType.Dynamic, true);
        // Estimated release energy, equivalent to 0.96 m/s plus 35% of the incident kinetic energy.
        roll(b.body, side(3), Math.sqrt(0.35 * approach ** 2 + 48 ** 2));
      });
    }
  });
  return (b: Ball, time: number) => {
    for (const action of actions) if (!b.done) action(b, time);
  };
}
