import { mechanisms, supports } from './mechanisms';
import { compatible, type Trace } from './replay';
import R from '@dimforge/rapier3d-compat';
import {
  MARBLE_RADIUS as radius,
  arcPoints,
  cellCentre,
  exitPoint,
  grooveHeight,
  sideDirection,
  worldSide,
  type Vec3
} from './geometry';
import type { SceneResponse } from './types';

// Use scene units for stable contact tolerances at marble scale.
const metres = 0.02;
const hz = 480;
const frameStep = 4;
export const fps = hz / frameStep;
let ready: Promise<void> | undefined;
// Sweep a concave channel through each tile. Leave the middle of a crossing
// open so the two paths can interact. No guide forces act on the ball.
function channel(w: R.World, path: Vec3[], cross = false) {
  const vertices: number[] = [],
    indices: number[] = [];
  const profile = [
    [-0.58, 0.68],
    [-0.56, 0.39],
    [-0.46, 0.2],
    [-0.27, 0.048],
    [-0.12, 0],
    [0.12, 0],
    [0.27, 0.048],
    [0.46, 0.2],
    [0.56, 0.39],
    [0.58, 0.68]
  ];
  const width = profile.length;
  path.forEach(([x, y, z], i) => {
    const a = path[Math.max(0, i - 1)],
      b = path[Math.min(i + 1, path.length - 1)];
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      d = Math.hypot(dx, dz);
    for (const [side, h] of profile)
      vertices.push(x - (side * 0.8 * dz) / d, y + h, z + (side * 0.8 * dx) / d);
    if (!i) return;
    for (let j = 0; j < width - 1; j++) {
      if (cross && (i === 2 || i === 3) && j !== 4) continue;
      const k = (i - 1) * width + j;
      indices.push(k, k + 1, k + width, k + 1, k + width + 1, k + width);
    }
  });
  return w.createCollider(
    R.ColliderDesc.trimesh(new Float32Array(vertices), new Uint32Array(indices))
      .setFriction(0.28)
      .setRestitution(0.04)
  );
}
function build(w: R.World, { scene, marbles }: SceneResponse) {
  const goals: Vec3[] = [];
  scene.tiles.forEach((t, i) => {
    const [x, z] = cellCentre(t.cell),
      y = grooveHeight(scene, t);
    const c: Vec3 = [x, y, z];
    const port = (s: number) => exitPoint(t.cell, s, y);
    if (t.kind === 'Starter') {
      const sides = new Set(marbles.filter((m) => m.start === i).map((m) => m.run.steps[0].left!));
      for (const s of sides) channel(w, [c, port(s)]);
    } else if (t.kind.startsWith('Goal')) {
      goals.push(c);
      for (const e of scene.exits[t.kind]) channel(w, [port(worldSide(e.side, t.rotation)), c]);
    } else if (t.kind === 'Cross') {
      w.createCollider(R.ColliderDesc.cylinder(0.1, 1.25).setTranslation(x, y - 0.1, z));
      for (const pair of scene.grooves.Cross) {
        const [a, b] = pair.map((s) => port(worldSide(s, t.rotation)));
        const inner = ([u, , v]: Vec3): Vec3 => [x + (u - x) * 0.54, y, z + (v - z) * 0.54];
        channel(w, [a, inner(a), c, inner(b), b], true);
      }
    } else if (t.kind === 'Curve') {
      for (const [a, b] of scene.grooves[t.kind])
        channel(
          w,
          arcPoints(port(worldSide(a, t.rotation)), port(worldSide(b, t.rotation)), c, 32)
        );
    }
  });
  for (const rail of scene.rails) {
    const [a, b] = rail.ends.map((e) => e.point!);
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      length = Math.hypot(dx, dz);
    const rod = 0.09,
      offset = 0.29,
      drop = Math.sqrt((radius + rod) ** 2 - offset ** 2) - radius;
    for (const k of [-offset, offset]) {
      const point = ([x, y, z]: Vec3) => ({
        x: x - (k * dz) / length,
        y: y - drop,
        z: z + (k * dx) / length
      });
      const p = point(a),
        q = point(b);
      const dir = { x: q.x - p.x, y: q.y - p.y, z: q.z - p.z };
      const len = Math.hypot(dir.x, dir.y, dir.z);
      const norm = Math.sqrt(2 * len * (len + dir.y));
      w.createCollider(
        R.ColliderDesc.capsule(len / 2, rod)
          .setTranslation((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
          .setRotation({ x: dir.z / norm, y: 0, z: -dir.x / norm, w: (len + dir.y) / norm })
          .setFriction(0.2)
      );
    }
  }
  return goals;
}
export async function simulate(data: SceneResponse, launch = 0.32): Promise<Trace[]> {
  if (!compatible(data)) throw Error('Unsupported pieces');
  await (ready ??= R.init());
  const world = new R.World({ x: 0, y: -9.81 / metres, z: 0 });
  try {
    world.timestep = 1 / hz;
    const goals = build(world, data);
    supports(world, data.scene);
    const update = mechanisms(world, data.scene, channel);
    const balls = data.marbles.map((m) => {
      const t = data.scene.tiles[m.start],
        [x, z] = cellCentre(t.cell),
        [dx, dz] = sideDirection(m.run.steps[0].left!);
      const v = launch / metres;
      const body = world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(
            x + dx * 0.72,
            grooveHeight(data.scene, t) + radius + 0.002,
            z + dz * 0.72
          )
          .setLinvel(v * dx, 0, v * dz)
          .setAngvel({ x: (v * dz) / radius, y: 0, z: (-v * dx) / radius })
          .setLinearDamping(0.12)
          .setAngularDamping(0.08)
          .setCcdEnabled(true)
      );
      world.createCollider(
        R.ColliderDesc.ball(radius).setMass(0.016).setFriction(0.24).setRestitution(0.12),
        body
      );
      const trace: Trace = { positions: [], events: [], result: 'timeout', seconds: 0, peak: 0 };
      return { body, trace, still: 0, done: false };
    });
    for (let step = 0; step <= hz * 15; step++) {
      if (step) world.step();
      for (const b of balls) if (!b.done) update(b, step / hz);
      if (step % frameStep) continue;
      for (const b of balls) {
        if (b.done) continue;
        const { body, trace } = b;
        const { x, y, z } = body.translation(),
          v = body.linvel();
        const speed = Math.hypot(v.x, v.y, v.z) * metres;
        trace.positions.push([x, y, z]);
        trace.seconds = step / hz;
        trace.peak = Math.max(trace.peak, speed);
        b.still = speed < 0.025 ? b.still + 1 : 0;
        if (
          goals.some(
            ([u, h, w]) => Math.hypot(x - u, z - w) < 0.87 && Math.abs(y - h - radius) < 0.45
          )
        )
          trace.result = 'finished';
        else if (y < -0.5) trace.result = 'fell';
        else if (b.still > fps * 0.65) trace.result = 'stalled';
        else continue;
        body.setEnabled(false);
        b.done = true;
      }
      if (balls.every((b) => b.done)) break;
    }
    return balls.map((b) => b.trace);
  } finally {
    world.free();
  }
}
