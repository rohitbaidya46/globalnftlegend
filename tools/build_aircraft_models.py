"""
Builds the 3D aircraft models for Sky Legend Flight (web/flight/models/*.glb).

Original, procedurally built models (no third-party assets): smooth lofted fuselages, airfoil-shaped wings
and tails, engines, cockpit glass, cabin windows, paint and landing gear. Moving parts are separate nodes so
the game can animate them: "gear" (shown/hidden), "rotor", "tailrotor" and "prop".

glTF axes used here: +X = forward (nose), +Y = up, +Z = right wing. Units: metres.

    pip install trimesh numpy
    python3 tools/build_aircraft_models.py
"""
import json
import math
from pathlib import Path

import numpy as np
import trimesh
from trimesh.visual.material import PBRMaterial

OUT = Path(__file__).resolve().parent.parent / "web" / "flight" / "models"
OUT.mkdir(parents=True, exist_ok=True)


def mat(rgb, metal=0.1, rough=0.45, alpha=1.0):
    r, g, b = [int(rgb[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    m = PBRMaterial(baseColorFactor=[r, g, b, alpha], metallicFactor=metal, roughnessFactor=rough, doubleSided=False)
    if alpha < 1:
        m.alphaMode = "BLEND"
    return m


def mesh(v, f):
    return trimesh.Trimesh(vertices=np.array(v, float), faces=np.array(f, int), process=True)


# ---------------------------------------------------------------- shapes
def loft(sections, n=32, cap=True):
    """Tube through cross-sections (x, centre_y, half_width_z, half_height_y). Ellipse cross-sections."""
    v, f = [], []
    for (x, cy, rz, ry) in sections:
        for k in range(n):
            a = 2 * math.pi * k / n
            v.append([x, cy + ry * math.sin(a), rz * math.cos(a)])
    for i in range(len(sections) - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            c, d = a + n, b + n
            f += [[a, c, b], [b, c, d]]
    if cap:
        for idx, rev in ((0, True), (len(sections) - 1, False)):
            x, cy, rz, ry = sections[idx]
            centre = len(v); v.append([x, cy, 0])
            for k in range(n):
                a, b = idx * n + k, idx * n + (k + 1) % n
                f.append([centre, a, b] if rev else [centre, b, a])
    m = mesh(v, f)
    m.fix_normals()
    return m


AIRFOIL = [(1.0, 0.0), (0.75, 0.035), (0.45, 0.06), (0.2, 0.062), (0.06, 0.042), (0.0, 0.0), (0.06, -0.03), (0.2, -0.04), (0.45, -0.035), (0.75, -0.018)]


def surface(le_root, chord_root, span, chord_tip, sweep, dihedral, thick=1.0, vertical=False, mirror=True):
    """Wing-like surface. le_root = (x, y) of the root leading edge. Span goes along +Z (or +Y if vertical)."""
    parts = []
    for side in ((1, -1) if mirror and not vertical else (1,)):
        v, f = [], []
        for j, (chord, off_x, off_s, off_d) in enumerate(((chord_root, 0, 0, 0), (chord_tip, sweep, span, dihedral))):
            for (px, py) in AIRFOIL:
                x = le_root[0] - off_x - px * chord           # leading edge is the front (larger x)
                t = py * chord * thick
                if vertical:
                    v.append([x, le_root[1] + off_s, t])
                else:
                    v.append([x, le_root[1] + off_d + t, side * (off_s + 0.0)])
        n = len(AIRFOIL)
        for k in range(n):
            a, b = k, (k + 1) % n
            f += [[a, b, a + n], [b, b + n, a + n]]
        f += [[0, k + 1, k] for k in range(1, n - 1)]                 # root cap
        f += [[n, n + k, n + k + 1] for k in range(1, n - 1)]         # tip cap
        m = mesh(v, f)
        m.fix_normals()
        parts.append(m)
    return trimesh.util.concatenate(parts)


def cylinder_x(x0, x1, y, z, r0, r1=None, n=24):
    r1 = r0 if r1 is None else r1
    return loft([(x1, y, r1 * 0.85, r1 * 0.85), (x1 - (x1 - x0) * 0.05, y, r1, r1), (x0 + (x1 - x0) * 0.08, y, r0, r0), (x0, y, r0 * 0.6, r0 * 0.6)], n=n)


def box(c, size):
    b = trimesh.creation.box(extents=size)
    b.apply_translation(c)
    return b


def wheel(x, y, z, r, w):
    c = trimesh.creation.cylinder(radius=r, height=w, sections=20)
    c.apply_translation([x, y, z])
    return c


def strut(p0, p1, r=0.08):
    return trimesh.creation.cylinder(radius=r, segment=[p0, p1], sections=10)


# ---------------------------------------------------------------- fuselages
def airliner_body(L, R, nose=0.12, tail=0.24, tail_up=0.55):
    """Fuselage of length L and radius R: round nose, long cylinder, tail cone rising upward."""
    s = []
    for u in np.linspace(0, 1, 12):                    # nose: u = 0 at the tip, 1 where the cylinder starts
        x = L / 2 - nose * L * u
        k = math.sqrt(max(0.0, 1 - (1 - u) ** 2)) ** 0.9   # rounded (elliptical) nose
        s.append((x, -R * 0.18 * (1 - k), max(0.03, R * k), max(0.03, R * k * 0.98)))
    body = [(L / 2 - nose * L, 0, R, R * 0.98), (-L / 2 + tail * L, 0, R, R * 0.98)]
    tl = []
    for t in np.linspace(0, 1, 8)[1:]:                 # tail cone
        x = -L / 2 + tail * L * (1 - t)
        k = 1 - t * 0.92
        tl.append((x, R * tail_up * t ** 1.3, R * k, R * k * 0.98))
    secs = sorted(s + body + tl, key=lambda q: -q[0])
    return loft(secs, n=36)


def windows(L, R, n_rows=1, x0=None, x1=None, y=0.25):
    """A thin dark band of cabin windows along both sides."""
    x0 = L / 2 - 0.2 * L if x0 is None else x0
    x1 = -L / 2 + 0.3 * L if x1 is None else x1
    parts = []
    count = max(6, int((x0 - x1) / 0.9))
    for i in range(count):
        x = x0 - i * (x0 - x1) / count
        for side in (1, -1):
            parts.append(box([x, R * y, side * R * 0.985], [0.32, 0.38, 0.04]))
    return trimesh.util.concatenate(parts)


def cockpit_glass(L, R, nose=0.12):
    x = L / 2 - nose * L * 0.55
    g = loft([(x + R * 0.35, R * 0.38, R * 0.45, R * 0.1), (x, R * 0.56, R * 0.72, R * 0.16), (x - R * 0.4, R * 0.66, R * 0.66, R * 0.12)], n=20)
    return g


# ---------------------------------------------------------------- the aircraft
def build(kind):
    P = []     # (node name, mesh, material)
    if kind in ("jet", "heavy", "bizjet", "turboprop"):
        spec = {
            "jet": dict(L=38, R=2.0, span=17, cr=6.5, ct=1.6, sweep=6.0, dih=1.2, wx=1.5, wy=-1.1, engines=[(6.0, -1.6)], eng_r=1.05, eng_l=4.2,
                        body="#F4F6F8", tail="#5B2CC9", belly="#C9D1DA", ht=6.5, hs=1.8, vfin=6.2),
            "heavy": dict(L=70, R=3.3, span=32, cr=12, ct=3.0, sweep=13, dih=2.0, wx=6, wy=-1.6, engines=[(10, -2.6), (20, -1.6)], eng_r=1.5, eng_l=6.0,
                          body="#F7F7F5", tail="#B3242B", belly="#D7DADE", ht=11, hs=3.5, vfin=10.5),
            "bizjet": dict(L=18, R=1.05, span=7.5, cr=3.0, ct=1.0, sweep=2.4, dih=0.5, wx=0.8, wy=-0.6, engines=[], eng_r=0.55, eng_l=2.8,
                           body="#1E2330", tail="#C9A43A", belly="#2C3344", ht=3.0, hs=1.0, vfin=3.2, tail_engines=True, t_tail=True),
            "turboprop": dict(L=27, R=1.45, span=13.5, cr=2.4, ct=1.5, sweep=0.3, dih=0.6, wx=2.0, wy=1.25, engines=[(4.0, 0)], eng_r=0.65, eng_l=4.0,
                              body="#F4F4F0", tail="#E07A1F", belly="#CFCFCF", ht=4.2, hs=0.7, vfin=4.6, props=True, t_tail=True),
        }[kind]
        L, R = spec["L"], spec["R"]
        P.append(("body", airliner_body(L, R), mat(spec["body"], 0.15, 0.35)))
        if spec.get("hump"):
            P.append(("body", loft([(L * 0.42, R * 0.55, R * 0.55, R * 0.55), (L * 0.3, R * 0.75, R * 0.75, R * 0.65), (L * 0.12, R * 0.6, R * 0.7, R * 0.6), (L * 0.05, R * 0.2, R * 0.5, R * 0.4)], n=24), mat(spec["body"], 0.15, 0.35)))
        P.append(("body", loft([(L * 0.2, -R * 0.55, R * 0.75, R * 0.5), (-L * 0.1, -R * 0.55, R * 0.8, R * 0.5)], n=24), mat(spec["belly"], 0.1, 0.5)))
        P.append(("body", cockpit_glass(L, R), mat("#1A2433", 0.6, 0.1)))
        P.append(("body", windows(L, R), mat("#20262E", 0.5, 0.2)))
        # wings
        wy = spec["wy"]
        P.append(("body", surface((spec["wx"], wy), spec["cr"], spec["span"], spec["ct"], spec["sweep"], spec["dih"], thick=1.2), mat("#D9DEE4", 0.35, 0.35)))
        # winglets
        for side in (1, -1):
            tipx = spec["wx"] - spec["sweep"]
            w = surface((tipx - spec["ct"] * 0.1, wy + spec["dih"]), spec["ct"] * 0.8, spec["ct"] * 0.9, spec["ct"] * 0.35, spec["ct"] * 0.5, 0, vertical=True)
            w.apply_translation([0, 0, side * spec["span"]])
            P.append(("body", w, mat(spec["tail"], 0.2, 0.4)))
        # tail
        fin_x = -L / 2 + spec["vfin"] * 0.9
        P.append(("body", surface((fin_x, R * 0.6), spec["vfin"] * 0.9, spec["vfin"], spec["vfin"] * 0.4, spec["vfin"] * 0.75, 0, vertical=True), mat(spec["tail"], 0.2, 0.4)))
        if spec.get("t_tail"):
            P.append(("body", surface((fin_x - spec["vfin"] * 0.75, R * 0.6 + spec["vfin"]), spec["ht"] * 0.42, spec["ht"] * 0.75, spec["ht"] * 0.25, spec["ht"] * 0.2, 0.1), mat("#D9DEE4", 0.3, 0.35)))
        else:
            P.append(("body", surface((-L / 2 + spec["ht"] * 0.75, R * 0.55), spec["ht"] * 0.5, spec["ht"], spec["ht"] * 0.22, spec["ht"] * 0.45, spec["ht"] * 0.12), mat("#D9DEE4", 0.3, 0.35)))
        # engines
        for (zz, ddy) in spec["engines"]:
            for side in (1, -1):
                ex = spec["wx"] - zz * spec["sweep"] / spec["span"] + spec["eng_l"] * 0.55
                ey = wy + ddy + (zz / spec["span"]) * spec["dih"]
                if spec.get("props"):
                    ey = wy - 0.1
                    P.append(("body", cylinder_x(ex - spec["eng_l"] * 1.2, ex + 0.3, ey, side * zz, spec["eng_r"], spec["eng_r"] * 0.8), mat("#EDEDED", 0.2, 0.4)))
                    spin = loft([(ex + 0.9, ey, 0.05, 0.05), (ex + 0.6, ey, 0.3, 0.3), (ex + 0.3, ey, 0.35, 0.35)], n=16)
                    spin.apply_translation([0, 0, side * zz])
                    P.append(("body", spin, mat("#2B2B2B", 0.4, 0.3)))
                    prop = trimesh.util.concatenate([box([0, 0, 0], [0.12, 3.6, 0.28]), box([0, 0, 0], [0.12, 0.28, 3.6])])
                    P.append(("prop" + ("R" if side > 0 else "L"), prop, mat("#1C1C1C", 0.2, 0.6), [ex + 0.45, ey, side * zz]))
                else:
                    nac = cylinder_x(ex - spec["eng_l"], ex, ey, 0, spec["eng_r"], spec["eng_r"] * 0.92)
                    nac.apply_translation([0, 0, side * zz])
                    P.append(("body", nac, mat("#E3E6EA", 0.5, 0.3)))
                    fan = trimesh.creation.cylinder(radius=spec["eng_r"] * 0.82, height=0.05, sections=24)
                    fan.apply_transform(trimesh.transformations.rotation_matrix(math.pi / 2, [0, 1, 0]))
                    fan.apply_translation([ex - 0.1, ey, side * zz])
                    P.append(("body", fan, mat("#2A2E35", 0.7, 0.3)))
                    pyl = box([ex - spec["eng_l"] * 0.4, ey + spec["eng_r"] * 0.9, side * zz], [spec["eng_l"] * 0.7, abs(ddy) * 0.6 + 0.2, 0.25])
                    P.append(("body", pyl, mat("#D9DEE4", 0.3, 0.4)))
        if spec.get("tail_engines"):
            for side in (1, -1):
                nac = cylinder_x(-L / 2 + 3.0, -L / 2 + 3.0 + spec["eng_l"], R * 0.55, side * (R + 0.65), spec["eng_r"], spec["eng_r"] * 0.9)
                P.append(("body", nac, mat("#3A4150", 0.5, 0.3)))
                P.append(("body", box([-L / 2 + 4.3, R * 0.55, side * (R + 0.25)], [1.2, 0.25, 0.7]), mat("#3A4150", 0.4, 0.4)))
        # landing gear (hidden in flight)
        gy = -R - (1.1 if kind != "heavy" else 2.0)
        g = [strut([L * 0.35, -R * 0.8, 0], [L * 0.35, gy + 0.35, 0]), wheel(L * 0.35, gy + 0.35, 0, 0.35, 0.25)]
        for side in (1, -1):
            mx = spec["wx"] - spec["cr"] * 0.55
            g += [strut([mx, wy, side * R * 1.3], [mx, gy + 0.55, side * R * 1.3], 0.12), wheel(mx, gy + 0.55, side * R * 1.3, 0.55, 0.4), wheel(mx - 1.2, gy + 0.55, side * R * 1.3, 0.55, 0.4)]
        P.append(("gear", trimesh.util.concatenate(g), mat("#2A2A2A", 0.3, 0.6)))
        info = {"gearDrop": -gy}
    elif kind == "trainer":
        L, R = 8.3, 0.62
        P.append(("body", loft([(4.0, -0.05, 0.42, 0.42), (3.4, 0, 0.55, 0.55), (2.0, 0.05, R, 0.7), (0.0, 0.1, R, 0.72), (-1.5, 0.15, 0.45, 0.5), (-3.5, 0.3, 0.2, 0.25), (-4.2, 0.38, 0.08, 0.1)], n=28), mat("#F2F2F2", 0.1, 0.4)))
        P.append(("body", loft([(2.0, 0.55, 0.5, 0.25), (0.8, 0.85, 0.58, 0.35), (-0.6, 0.78, 0.5, 0.3)], n=20), mat("#2A3A4E", 0.6, 0.1)))
        P.append(("body", box([0.4, 0.9, 0], [1.6, 0.08, 10.8]), mat("#F2F2F2", 0.1, 0.4)))     # high wing (simple slab)
        P.append(("body", surface((1.2, 0.95), 1.55, 5.5, 1.3, 0.0, 0.15, thick=1.4), mat("#F2F2F2", 0.1, 0.4)))
        for side in (1, -1):
            P.append(("body", strut([0.6, -0.2, side * 0.6], [0.5, 0.85, side * 2.6], 0.04), mat("#CCCCCC", 0.3, 0.5)))
        P.append(("body", surface((-2.9, 0.35), 1.2, 1.7, 0.6, 0.6, 0.0), mat("#2F6F8F", 0.2, 0.4)))
        P.append(("body", surface((-2.7, 0.45), 1.3, 1.5, 0.6, 0.9, 0, vertical=True), mat("#2F6F8F", 0.2, 0.4)))
        P.append(("body", box([1.0, -0.2, 0.62], [3.0, 0.12, 0.02]), mat("#2F6F8F", 0.2, 0.4)))
        P.append(("body", box([1.0, -0.2, -0.62], [3.0, 0.12, 0.02]), mat("#2F6F8F", 0.2, 0.4)))
        P.append(("prop", trimesh.util.concatenate([box([0, 0, 0], [0.06, 1.9, 0.14])]), mat("#1C1C1C", 0.2, 0.6), [4.15, -0.05, 0]))
        P.append(("body", loft([(4.35, -0.05, 0.02, 0.02), (4.15, -0.05, 0.14, 0.14), (4.0, -0.05, 0.2, 0.2)], n=12), mat("#DD3333", 0.3, 0.3)))
        g = [strut([2.6, -0.5, 0], [2.6, -1.05, 0], 0.04), wheel(2.6, -1.1, 0, 0.2, 0.12)]
        for side in (1, -1):
            g += [strut([0.4, -0.5, side * 0.5], [0.4, -1.0, side * 1.2], 0.05), wheel(0.4, -1.05, side * 1.25, 0.25, 0.15)]
        P.append(("gearfixed", trimesh.util.concatenate(g), mat("#2A2A2A", 0.3, 0.6)))
        info = {"gearDrop": 1.35}
    elif kind == "fighter":
        L = 15.0
        P.append(("body", loft([(7.5, 0, 0.02, 0.02), (6.0, 0.05, 0.35, 0.32), (3.5, 0.15, 0.6, 0.55), (1.0, 0.1, 0.75, 0.6), (-3.0, 0.1, 0.8, 0.55), (-6.0, 0.15, 0.6, 0.5), (-7.4, 0.15, 0.48, 0.45)], n=28), mat("#7F8A94", 0.4, 0.35)))
        P.append(("body", loft([(4.8, 0.5, 0.06, 0.06), (3.6, 0.65, 0.38, 0.28), (2.2, 0.65, 0.36, 0.24), (1.4, 0.45, 0.2, 0.1)], n=20), mat("#C9A227", 0.8, 0.05, 0.85)))
        P.append(("body", surface((2.5, 0), 6.5, 4.8, 1.2, 5.2, -0.1, thick=0.6), mat("#7F8A94", 0.4, 0.35)))
        P.append(("body", surface((-4.6, 0.05), 2.6, 2.7, 0.9, 1.9, -0.2, thick=0.6), mat("#7F8A94", 0.4, 0.35)))
        P.append(("body", surface((-3.6, 0.6), 3.8, 3.2, 1.0, 2.8, 0, vertical=True, thick=0.6), mat("#55606B", 0.4, 0.35)))
        P.append(("body", box([-0.5, -0.55, 0], [3.5, 0.5, 1.1]), mat("#6C767F", 0.4, 0.4)))
        P.append(("body", cylinder_x(-7.9, -7.0, 0.15, 0, 0.46, 0.5), mat("#3A3A3A", 0.8, 0.3)))
        g = [strut([4.5, -0.4, 0], [4.5, -1.6, 0], 0.07), wheel(4.5, -1.7, 0, 0.25, 0.15)]
        for side in (1, -1):
            g += [strut([-1.0, -0.5, side * 0.9], [-1.0, -1.5, side * 1.2], 0.09), wheel(-1.0, -1.6, side * 1.25, 0.35, 0.22)]
        P.append(("gear", trimesh.util.concatenate(g), mat("#2A2A2A", 0.3, 0.6)))
        info = {"gearDrop": 1.95}
    elif kind == "heli":
        P.append(("body", loft([(2.3, 0.1, 0.05, 0.05), (2.0, 0.15, 0.6, 0.6), (1.0, 0.2, 0.85, 0.85), (-0.6, 0.25, 0.8, 0.85), (-1.4, 0.35, 0.45, 0.5), (-2.0, 0.55, 0.18, 0.18), (-6.0, 0.7, 0.1, 0.1), (-6.3, 0.72, 0.06, 0.06)], n=28), mat("#C0392B", 0.25, 0.35)))
        P.append(("body", loft([(2.25, 0.2, 0.06, 0.06), (1.9, 0.35, 0.62, 0.55), (1.0, 0.6, 0.78, 0.55), (0.6, 0.75, 0.6, 0.3)], n=20), mat("#1B2633", 0.7, 0.08, 0.85)))
        P.append(("body", loft([(0.5, 1.0, 0.45, 0.25), (-0.4, 1.05, 0.5, 0.28), (-1.2, 0.95, 0.3, 0.2)], n=16), mat("#8E2A20", 0.3, 0.4)))
        P.append(("body", surface((-5.4, 0.75), 1.1, 1.5, 0.5, 0.7, 0, vertical=True, thick=0.8), mat("#1F1F1F", 0.2, 0.5)))
        P.append(("body", surface((-4.8, 0.7), 0.7, 0.8, 0.4, 0.2, 0, thick=0.8), mat("#1F1F1F", 0.2, 0.5)))
        P.append(("body", box([0.2, 0.25, 0.81], [2.2, 0.08, 0.02]), mat("#F2F2F2", 0.2, 0.4)))
        P.append(("body", box([0.2, 0.25, -0.81], [2.2, 0.08, 0.02]), mat("#F2F2F2", 0.2, 0.4)))
        P.append(("body", trimesh.creation.cylinder(radius=0.12, height=0.5, sections=12, transform=trimesh.transformations.translation_matrix([-0.1, 1.35, 0]) @ trimesh.transformations.rotation_matrix(math.pi / 2, [1, 0, 0])), mat("#333333", 0.6, 0.3)))
        sk = []
        for side in (1, -1):
            sk += [strut([1.6, -1.05, side * 0.95], [-1.8, -1.05, side * 0.95], 0.06), strut([0.9, -0.5, side * 0.6], [0.9, -1.05, side * 0.95], 0.05), strut([-0.9, -0.5, side * 0.6], [-0.9, -1.05, side * 0.95], 0.05)]
        P.append(("body", trimesh.util.concatenate(sk), mat("#2A2A2A", 0.5, 0.4)))
        blades = trimesh.util.concatenate([box([0, 0, 0], [10.6, 0.05, 0.3]), box([0, 0, 0], [0.3, 0.05, 10.6]), trimesh.creation.cylinder(radius=0.22, height=0.2, sections=12, transform=trimesh.transformations.rotation_matrix(math.pi / 2, [1, 0, 0]))])
        P.append(("rotor", blades, mat("#1A1A1A", 0.3, 0.5), [-0.1, 1.62, 0]))
        tr = trimesh.util.concatenate([box([0, 0, 0], [0.12, 1.5, 0.04]), box([0, 0, 0], [1.5, 0.12, 0.04])])
        P.append(("tailrotor", tr, mat("#1A1A1A", 0.3, 0.5), [-5.9, 1.15, 0.22]))
        info = {"gearDrop": 1.1}
    return P, info


def export(kind):
    parts, info = build(kind)
    scene = trimesh.Scene()
    for i, item in enumerate(parts):
        name, m, material = item[0], item[1], item[2]
        m = m.copy()
        m.visual = trimesh.visual.TextureVisuals(material=material)
        transform = trimesh.transformations.translation_matrix(item[3]) if len(item) > 3 else np.eye(4)
        # moving parts keep their own node name; static parts get unique names
        node = name if name not in ("body",) else "body_%d" % i
        scene.add_geometry(m, node_name=node, geom_name=node + "_mesh", transform=transform)
    path = OUT / (kind + ".glb")
    path.write_bytes(scene.export(file_type="glb"))
    tris = sum(len(g.faces) for g in scene.geometry.values())
    print(f"{kind}: {path.stat().st_size // 1024} KB, {tris} triangles")
    return info


meta = {k: export(k) for k in ("trainer", "turboprop", "jet", "bizjet", "heavy", "fighter", "heli")}
(OUT / "models.json").write_text(json.dumps(meta))
