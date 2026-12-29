"""Private fit trials. Run from MarbleRunSim with NumPy, SciPy and trimesh 4.12."""
from pathlib import Path
import json
from zipfile import ZipFile, ZIP_DEFLATED
from scipy.spatial import cKDTree
import math
import numpy as np
import trimesh as tm

OUT = Path(".local/prototypes")
SOURCE = Path("frontend/static/prints/4861645/Rail_73mm.stl")
PITCH = 60.0
CUT = 11.0
STEPS = 112


def connector():
    rail = tm.load(SOURCE)
    assert rail.is_volume and np.allclose(rail.extents, (73, 16.74, 8.5), atol=.001)
    rail.apply_translation([36.5, 0, 4.25] - rail.bounds.mean(axis=0))
    # Keep the pins, underside and shoulders at the source scale and orientation.
    v, f, _ = tm.intersections.slice_faces_plane(
        rail.vertices, rail.faces, np.array([-1., 0, 0]), np.array([CUT, 0., 0.]))
    tip = tm.Trimesh(v, f)
    boundary = tip.edges[tm.grouping.group_rows(tip.edges_sorted, require_count=1)]
    assert np.allclose(tip.vertices[boundary, 0], CUT)
    assert len(np.unique(boundary)) == len(boundary) == 402
    return tip, boundary


def generate(kind, demo):
    tip, boundary = connector()
    # Transform the app's axial coordinates to a right-handed, Z-up print bed.
    rail = demo["rails"][0]
    high, low = [demo["tiles"][rail[k]] for k in ("from", "to")]
    drop = (high["level"] - low["level"]) * 5
    q, r = np.subtract(high["cell"], low["cell"])
    delta = PITCH * np.array([-q * math.sqrt(3)/2, r + q/2])
    def direction(side):
        a = math.radians(90 - 60 * side)
        return np.array([math.cos(a), math.sin(a)])
    start = direction(rail["from_side"])
    finish = -direction(rail["to_side"])
    left = np.array([-start[1], start[0]])
    sign = np.sign(finish @ left)
    assert drop == 30 and np.isclose(start @ finish, .5)
    # Two 6.5 mm insertions plus straight leads before the tangent arc.
    inset = (73 - PITCH) / 2
    lead = CUT - inset
    chord = delta - (PITCH/2 + lead) * (start + finish)
    angle = math.pi / 3
    radius = np.linalg.norm(chord) / (2 * math.sin(angle/2))
    assert np.allclose(chord, radius * (start*math.sin(angle) + sign*left*(1-math.cos(angle))))

    def frame(u):
        a = sign * angle * u
        tangent = np.array([math.cos(a), math.sin(a), 0])
        lateral = np.array([-math.sin(a), math.cos(a), 0])
        centre = np.array([CUT + radius*math.sin(angle*u), sign*radius*(1-math.cos(a)),
                           drop*(1-u*u*(3-2*u))])
        slope = -6*drop*u*(1-u)/(radius*angle)
        up = (np.array([0., 0., 1.])-slope*tangent)/math.hypot(1,slope)
        return centre, tangent, lateral, up

    faces = [tip.faces]
    vertices = [tip.vertices + [0, 0, drop]]
    ids, edges = np.unique(boundary.flatten(), return_inverse=True)
    y, z = tip.vertices[ids, 1:].T
    previous = ids
    offset = len(tip.vertices)
    for step in range(1, STEPS+1):
        u = step/STEPS
        c, tangent, lateral, up = frame(u)
        if step == STEPS:
            # Mirror along the local tangent, reversing face winding too.
            p = tip.vertices
            vertices.append(c + np.outer(CUT-p[:,0], tangent) + np.outer(p[:,1], lateral)
                            + np.outer(p[:,2], up))
            faces.append(tip.faces[:,::-1]+offset)
            current = ids + offset
        else:
            # Extend the two retaining lips through the bend, leaving the running ribs alone.
            height = z + np.maximum(z-6.5, 0)*2*math.sin(math.pi*u)**2
            vertices.append(c + [0, 0, 4.05] + np.outer(y,lateral) + np.outer(height-4.05,up))
            current = offset + np.arange(len(ids))
            offset += len(ids)
        a,b = previous[edges].reshape(-1,2).T
        d,e = current[edges].reshape(-1,2).T
        faces.extend([np.column_stack((b,a,d)),np.column_stack((b,d,e))])
        previous = current

    mesh = tm.Trimesh(np.vstack(vertices), np.vstack(faces), process=False)
    # Check the exported single-precision mesh, not just the construction data.
    path = OUT / (kind+'.stl')
    mesh.export(path)
    solid = tm.load(path)
    assert solid.is_volume and solid.body_count == 1 and solid.nondegenerate_faces().all()
    assert np.allclose(solid.bounds[:,2], [0, drop+8.5], atol=.01)
    assert np.allclose(solid.volume, mesh.volume, rtol=1e-6)
    # Test a 13 mm sphere just above the running ribs at 61 stations.
    triangles = solid.triangles
    tree = cKDTree(triangles.mean(axis=1))
    reach = 6.5 + np.linalg.norm(triangles - triangles.mean(axis=1)[:, None], axis=2).max()
    for u in np.linspace(0, 1, 61):
        c, _, _, up = frame(u)
        centre = c + [0, 0, 4.05] + (9.5-4.05)*up
        nearby = triangles[tree.query_ball_point(centre, reach)]
        closest = tm.triangles.closest_point(nearby, np.broadcast_to(centre, (len(nearby), 3)))
        gap = np.linalg.norm(closest - centre, axis=1).min() - 6.5
        assert 0 < gap < 0.15, (u, gap)
    print(kind, len(solid.faces), solid.extents.round(2), round(solid.volume,2))
    return solid


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    demos = json.loads(Path('data/piece_demos.json').read_text())
    pair = [generate(k, demos[k]) for k in ('BernoulliSmallLeft','BernoulliSmallRight')]
    assert np.allclose(pair[0].extents, pair[1].extents, atol=.01)

    with ZipFile(OUT/'Bernoulli-fit-test.zip', 'w', ZIP_DEFLATED) as pack:
        for side in ('Left','Right'):
            file = OUT / ('BernoulliSmall'+side+'.stl')
            pack.write(file, file.name)
        pack.write(Path(__file__).with_name('fit-test.txt'), 'Fit-test-and-credits.txt')
