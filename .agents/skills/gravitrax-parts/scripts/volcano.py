"""Volcano V1. Run at repo root with manifold3d 4, numpy and trimesh 4."""
from pathlib import Path
import json
import math
import numpy as np
import trimesh as tm
from manifold3d import Manifold as M, Mesh

OUT = Path('.local/prototypes/Volcano-v1')
# Z=0 base underside. Input on +X. Exit angles follow the app side numbers.
sides = [e['side'] for e in json.loads(Path('data/tiles.json').read_text())['Volcano']['exits']]
assert sides == [0, 1, 3, 5]
EXITS = [60*s for s in sides[1:]]
SCREWS = [30, 150, 210, 330]


def box(x1, x2, half_width, bottom, top):
    return M.cube([x2-x1, 2*half_width, top-bottom]).translate([x1, -half_width, bottom])


def cyl(r, bottom, top, x=0, n=64):
    return M.cylinder(top-bottom, r, quality=n).translate([x, 0, bottom])


def hexagon(width, bottom, top):
    return turn(cyl(width/math.sqrt(3), bottom, top, n=6), 30)


def turn(part, degrees):
    return part.rotate([0, 0, degrees])


def up(part, dz):
    return part.translate([0, 0, dz])


def plate():
    # Shallow hex register centres the separate spacer interface for gluing.
    base = hexagon(59.6, 0, 3) - hexagon(30.2, -1, .6)
    base += cyl(5.55, 2.9, 11) - cyl(4.45, 2.8, 12)
    for angle in EXITS:
        base += turn(box(12, 16, 2.6, 2.8, 12.35), angle)
    for angle in SCREWS:
        sink = M.cylinder(1.7, 3.35, 1.65, quality=48).translate([26, 0, 0])
        base -= turn(sink + cyl(1.65, -1, 4, 26), angle)
    # The notch on the rim sits beneath the input.
    return base - box(28, 31, 2, -1, 4)


def housing():
    body = hexagon(59.6, 3, 34)
    # Lower shoulders stop the carriage. Square guide and enclosed latch tunnel.
    body -= cyl(7.05, 2, 23)
    body -= box(-3.35, 3.35, 3.35, 22, 36)
    body -= box(-8.4, 19, 4.7, 28, 31.4)
    body -= box(11.5, 32, 7.25, 23.9, 36)
    for angle in EXITS:
        cavity = box(3, 21, 5.45, 2, 23)
        cavity += box(8.8, 21, 7.25, 18, 36)
        cavity += box(20, 32, 7.25, 23.9, 36)
        body -= turn(cavity, angle)
    # Fork clearance accounts for a 6.5 mm insertion and 13 mm total width.
    for angle in [0]+EXITS:
        for y in (-5, 5):
            body -= turn(box(22.6, 32, 1.95, 21.0, 36).translate([0, y, 0]), angle)
    for angle in SCREWS:
        body -= turn(cyl(1.3, 2, 14, 26), angle)
    return body


def carrier():
    # Cocked position. The three ramps rise 5 mm as a single piece.
    part = cyl(6.6, 13, 18)
    part += box(-3, 3, 3, 17.9, 39)
    part -= box(-4, -1.5, 4, 28.4, 32.4)
    for angle in EXITS:
        arm = box(3, 20.55, 5, 13, 18)
        ramp = M.hull_points(np.array([[x, y, z] for x, h in [(9.3,22.3),(20.55,19.6)]
                                       for y in (-5,5) for z in (17.8,h)]))
        part += turn(arm+ramp, angle)
    return part


def trigger():
    # The short rear web hooks into the stem. A toothpick hole permits manual arming.
    return (box(-5.5, 17.5, 4.3, 28.4, 31.4)
            - box(-1.5, 5.5, 3.4, 28, 32)
            - cyl(1.1, 28, 32, 15.2))


def save(name, part):
    assert part.status().name == 'NoError' and len(part.decompose()) == 1, name
    m = part.to_mesh()
    mesh = tm.Trimesh(m.vert_properties[:, :3], m.tri_verts)
    mesh.apply_translation([0,0,-mesh.bounds[0,2]])
    file = OUT/(name+'.stl')
    mesh.export(file)
    solid = tm.load(file)
    print(name, solid.extents.round(2), round(solid.volume/1000,2), 'cm3', solid.is_volume, solid.body_count)
    assert solid.is_volume and solid.body_count == 1 and solid.nondegenerate_faces().all(), name


def clear(a, b, label):
    volume = (a ^ b).volume()
    assert volume < 1e-5, (label, volume)


def check(base, body, lift, key):
    clear(key,body,'slot')
    clear(base,body,'base')
    assert (up(lift,.5)^key).volume()>1  # Positive engagement when latched.
    for dx in np.linspace(0,2.5,11):
        k = key.translate([-dx,0,0])
        clear(k,body,'key path')
        clear(k,lift,'release')
        clear(k,up(lift,-.65),'reset')
    for dz in np.linspace(-.65,5,21):
        p = up(lift,dz)
        clear(p,body,'guide')
        clear(p,base,'stop')
        clear(p,key.translate([-2.4,0,0]),'stem')
    assert (up(lift,5.25)^body).volume()>1
    assert (up(lift,-.85)^base).volume()>1


def check_paths(body, lift, key):
    # Sweep the actual fork geometry at each edge using the community 73 mm rail.
    rail = tm.load('frontend/static/prints/4861645/Rail_73mm.stl')
    rail.apply_translation([60, 0, 25.25] - rail.bounds.mean(axis=0))
    gauge = M(Mesh(np.array(rail.vertices, dtype=np.float32),
                   np.array(rail.faces, dtype=np.uint32)))
    assert gauge.volume() > 0
    for angle in [0] + EXITS:
        clear(turn(gauge, angle), body, 'rail fork')
    marble = M.sphere(6.5, 64)
    for x in np.linspace(21.5, 38, 34):
        ball = marble.translate([x,0,30.4])
        clear(ball, body, 'inlet')
        clear(ball, gauge, 'rail transition')
        clear(ball, key.translate([-max(0,24-x),0,0]), 'button travel')

    # At rest the ball touches the inclined lift and the fixed exit lip.
    # After release it rolls over the edge of the ramp. Use the upper envelope
    # of both surfaces offset by a 6.5 mm sphere to check a continuous path.
    radius = 6.5
    slope = .24
    offset = radius * math.hypot(1, slope)
    def height(r, dz):
        contact = min(20.55, r - slope*radius/math.hypot(1,slope))
        ramp = 24.532 + dz - slope*contact + math.sqrt(max(0,radius**2-(r-contact)**2))
        floor = 23.9 + math.sqrt(max(0,radius**2-max(0,21-r)**2))
        return max(ramp, floor)
    a = 24.532 + offset - 23.9 - slope*21
    start = 21 - (math.sqrt(offset**2-a**2)-slope*a)/(1+slope**2)
    assert abs(start-15.57)<.01
    raised = up(lift,5)
    released = key.translate([-2.5,0,0])
    for angle in EXITS:
        for dz in np.linspace(0,5,11):
            ball = turn(marble.translate([start,0,height(start,dz)]),angle)
            clear(ball,body,'loaded bore')
            clear(ball,up(lift,dz),'lift face')
            clear(ball,released,'trigger clearance')
            clear(ball,key,'loaded latch')
        for r in np.linspace(start,31,40):
            ball = marble.translate([r,0,height(r,5)])
            clear(ball,gauge,'exit to rail')
            clear(turn(ball,angle),body,'exit')
            clear(turn(ball,angle),raised,'ramp')
    # Dimensions are proposed spring requirements, not factory specifications.
    k = .16
    weight = (3*9.0+lift.volume()/1000*1.25)*.00981
    assert k*(18-15) > weight
    print('Three exits and four sockets clear. Static load estimate',round(weight,3),'N')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    base, body, lift, key = plate(), housing(), carrier(), trigger()
    ring = hexagon(29.5,0,3.4)-hexagon(25, -1, 4)
    for name,part in [('01-base',base),('02-housing',body),('03-lift',lift),
                      ('04-trigger',key),('05-foot',ring)]:
        save(name,part)
    check(base,body,lift,key)
    check_paths(body,lift,key)
