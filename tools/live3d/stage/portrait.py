"""Paint the loop performers' expressions and hair in local coordinates."""

import numpy as np


def _paint_image(name, pixels):
    # Keep the packed PNG self-contained, including after the folder is moved.
    from tempfile import TemporaryDirectory
    from pathlib import Path

    h, w, _ = pixels.shape
    image = bp.data.images.new(name, width=w, height=h, alpha=True, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    with TemporaryDirectory() as folder:
        image.filepath_raw = str(Path(folder) / (name + ".png"))
        image.file_format = "PNG"
        image.save()
        image.pack()
        image.filepath_raw = "//" + name + ".png"
    return image


def _expression_tile(drum, closed, alternate):
    N = 1024
    y, x = np.mgrid[-1 : 1 : complex(N), -1 : 1 : complex(N)]
    a = abs(x)
    rgba = np.ones((N, N, 4), dtype=np.float32)
    rgb = rgba[:, :, :3]
    rgb[:] = (1, 0.645, 0.475)

    def color(mask, c):
        rgb[mask] = c

    def oval(u, v, w, h, c):
        color(((x - u) / w) ** 2 + ((y - v) / h) ** 2 < 1, c)

    outline = (0.045, 0.018, 0.035) if drum else (0.016, 0.019, 0.047)
    for index, side in enumerate([-1, 1]):
        cx = side * 0.375
        blushdist = ((x - side * 0.564) / 0.153) ** 2 + ((y + 0.316) / 0.082) ** 2
        f = np.clip(1.45 - blushdist, 0, 1)[:, :, None] * 0.82
        rgb[:] = rgb * (1 - f) + np.array([1, 0.244, 0.247]) * f
        for b in [-0.032, 0.032]:
            color(
                (abs(x - side * 0.564 - b - (y + 0.314) * 0.32) < 0.008)
                & (abs(y + 0.314) < 0.025),
                (1, 0.64, 0.473),
            )
        u = (x - cx) * side
        if closed in (index, 2):
            color(
                (abs(u) < 0.134) & (abs(y + 0.128 + 0.073 * (u / 0.134) ** 2) < 0.017),
                outline,
            )
        else:
            oval(cx, -0.136, 0.143, 0.181, outline)
            oval(cx, -0.146, 0.138, 0.166, (1, 0.949, 0.858))
            oval(cx, -0.126, 0.116, 0.159, outline)
            oval(
                cx,
                -0.162,
                0.098,
                0.111,
                (0.47, 0.146, 0.031) if drum else (0.15, 0.07, 0.58),
            )
            oval(cx, -0.103, 0.086, 0.126, outline)
            oval(cx - 0.044, -0.051, 0.039, 0.041, (1, 1, 1))
            oval(cx + 0.05, -0.194, 0.017, 0.018, (1, 0.889, 0.727))
            color(
                (u > 0.076)
                & (u < 0.181)
                & (
                    abs(y - (-0.047 + (u - 0.076) * 0.51))
                    < 0.018 * (1 - (u - 0.076) * 5)
                ),
                outline,
            )
        color(
            (abs(u) < 0.093) & (abs(y - (0.134 - 0.029 * (u / 0.093) ** 2)) < 0.013),
            (0.278, 0.084, 0.05) if drum else (0.069, 0.048, 0.076),
        )
    oval(0, -0.26, 0.028, 0.016, (0.854, 0.31, 0.168))
    if drum != alternate:
        boundary = -0.353 + 0.023 * (x / 0.133) ** 2
        chin = -0.472 + 0.142 * (x / 0.133) ** 2
        color((y < boundary) & (y > chin), (0.121, 0.026, 0.041))
        color((y < -0.405 - 1.85 * x * x) & (y > chin + 0.013), (0.965, 0.188, 0.231))
    else:
        color(
            (a < 0.127) & (abs(y - (-0.409 + 0.054 * (a / 0.127) ** 2)) < 0.016),
            outline,
        )
        for sign in [-1, 1]:
            oval(sign * 0.127, -0.355, 0.016, 0.016, outline)
    return rgba


def _portrait(drum):
    # Columns: open, wink, blink. Rows: main and alternate mouth.
    name = "Mel" if drum else "Nagi"
    atlas = np.vstack(
        [
            np.hstack(
                [
                    _expression_tile(drum, closed, alternate)
                    for closed in (-1, int(drum), 2)
                ]
            )
            for alternate in (False, True)
        ]
    )
    im = _paint_image(name, atlas)
    m = mat(name, (1, 0.65, 0.52), 0, 0.75)
    nodes = m.node_tree.nodes
    bs = nodes.get("Principled BSDF")
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = im
    link = m.node_tree.links.new
    coords = nodes.new("ShaderNodeTexCoord")
    shift = nodes.new("ShaderNodeVectorMath")
    shift.operation = "ADD"
    link(coords.outputs["UV"], shift.inputs[0])
    link(shift.outputs[0], tex.inputs[0])
    offset = shift.inputs[1]

    def express(beat, smile):
        column = 0 if smile == -1 else 2 if smile == 2 else 1
        row = int(cos(pi * beat) < -0.5)
        offset.default_value = (column / 3, row / 2, 0)
        # Keep the UVs on an atlas tile even during subframe playback.
        edit = bp.context.preferences.edit
        previous = edit.keyframe_new_interpolation_type
        try:
            edit.keyframe_new_interpolation_type = "CONSTANT"
            offset.keyframe_insert("default_value", frame=sc.frame_current)
        finally:
            edit.keyframe_new_interpolation_type = previous

    link(tex.outputs[0], bs.inputs["Base Color"])
    em = nodes.new("ShaderNodeEmission")
    link(tex.outputs[0], em.inputs[0])
    combo = nodes.new("ShaderNodeMixShader")
    combo.inputs[0].default_value = 0.59
    link(bs.outputs[0], combo.inputs[1])
    link(em.outputs[0], combo.inputs[2])
    link(combo.outputs[0], nodes.get("Material Output").inputs[0])
    return m, express


def _hair_paint(drum):
    # U follows each lock. V measures angle from the crown so the shine
    # stays at the same height across short bangs and long side sections.
    t, u = np.mgrid[0:pi:768j, -pi:pi:1536j]
    data = np.ones((*t.shape, 4), dtype=np.float32)
    rgb = data[:, :, :3]
    base = (0.32, 0.69, 0.17) if drum else (0.013, 0.026, 0.073)
    tip = (0.99, 0.135, 0.46) if drum else (0.027, 0.145, 0.39)
    edge = 1.23 + 0.28 * np.clip((abs(u) - 0.48) / 0.23, 0, 1) if drum else 1.97
    blend = np.clip((t - edge) / (0.35 if drum else 0.53), 0, 1)[:, :, None]
    rgb[:] = base * (1 - blend) + tip * blend

    # Tapered shadow strokes and a broken ribbon of reflected light.
    seams = [-1.5, -1.22, -0.96, -0.66, -0.30, 0.06, 0.29, 0.61, 0.89, 1.21, 1.52]
    for i, c in enumerate(seams):
        start = 0.33 + 0.23 * (i % 3)
        d = u - c - 0.062 * np.sin((t - 1.4) * 3 + i)
        width = np.clip((t - start) * 0.046, 0, 0.029)
        rgb[(d > -width * 2.4) & (d < width)] *= 0.72
        rgb[abs(d) < width * 0.39] *= 0.48
    shine = 0.92 + 0.046 * np.cos(5 * u) + 0.008 * np.sin(41 * u)
    width = 0.035 + 0.018 * np.cos(42 * u) + 0.008 * np.sin(97 * u)
    mask = (abs(t - shine) < width) & (np.cos(19 * u + 0.4) > -0.51)
    rgb[mask] = (0.67, 0.93, 0.36) if drum else (0.07, 0.116, 0.24)
    name = "Mint cap" if drum else "Indigo cap"
    im = _paint_image(name, data)
    m = mat(name, (1, 1, 1), 0, 0.69)
    bs = m.node_tree.nodes.get("Principled BSDF")
    tex = m.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = im
    for key in ("Base Color", "Emission Color"):
        m.node_tree.links.new(tex.outputs[0], bs.inputs[key])
    bs.inputs["Emission Strength"].default_value = 0.17
    return m


def _hair_cap(local, drum):
    # Angular position and height of the silhouette, from left to right.
    # Each peak exposes the forehead between two broad locks.
    fringe = (
        [
            (-0.70, 0.08),
            (-0.52, 0.19),
            (-0.34, 0.46),
            (-0.28, 0.59),
            (-0.17, 0.18),
            (-0.13, 0.29),
            (-0.065, -0.04),
            (0.09, 0.10),
            (0.14, 0.24),
            (0.15, 0.055),
            (0.24, 0.26),
            (0.31, 0.55),
            (0.43, 0.24),
            (0.55, 0.13),
            (0.70, 0.055),
        ]
        if drum
        else [
            (-0.70, 0.00),
            (-0.54, 0.18),
            (-0.47, 0.095),
            (-0.31, 0.51),
            (-0.16, 0.19),
            (-0.09, 0.075),
            (-0.06, 0.24),
            (0.035, 0.08),
            (0.16, 0.035),
            (0.19, 0.26),
            (0.22, 0.06),
            (0.35, 0.50),
            (0.44, 0.23),
            (0.54, 0.115),
            (0.70, 0.055),
        ]
    )
    sides = (
        [
            (0.70, 0.06),
            (0.77, -0.39),
            (0.90, -0.22),
            (0.95, -0.31),
            (1.13, 0.03),
            (1.34, -0.61),
            (1.47, -0.46),
            (1.7, -0.54),
        ]
        if drum
        else [
            (0.70, 0.00),
            (0.78, -0.41),
            (0.90, -0.22),
            (1.05, -0.71),
            (1.18, -0.91),
            (1.23, -0.61),
            (1.36, -0.83),
            (1.49, -0.55),
            (1.62, -0.87),
            (1.78, -0.62),
            (1.91, -0.85),
            (2.08, -0.76),
        ]
    )
    verts, polys, heights = [], [], []
    count = 320
    for i in range(count):
        phi = 2 * pi * i / count - pi
        a = abs(phi)
        profile, x = (fringe, phi) if a < 0.70 else (sides, a)
        z = np.interp(x, *zip(*profile))
        end = math.acos((z - 0.08) / 1.095)
        for j in range(26):
            t = 0.002 + (end - 0.002) * min(1, j / 22)
            r = sin(t)
            if not drum and t > 1.6:
                r = 1 + (0.09 * sin(14 * a) + 0.048) * (t - 1.6)
            # Sweep the fringe across the forehead and turn the sides
            # towards the cheeks, keeping the crown and the pins fixed.
            side = min(1, max(0, (a - 0.5) / 0.22))
            sweep = (-0.16 if drum else 0.23) * (t - 1.44) * (1 - side)
            sweep *= min(1, t)  # Keep adjacent columns ordered at the crown.
            curl = max(0, t - 1.46) * side * (0.43 if drum else 0.37)
            angle = phi + sweep - math.copysign(curl * max(0, min(1, 2 - a)), phi)
            r *= [1, 0.991, 0.975, 0.939][max(0, j - 22)]
            heights.append(t / pi)
            verts.append(
                (
                    1.057 * r * sin(angle),
                    -0.007 - 1.05 * r * cos(angle),
                    0.08 + 1.095 * cos(t) + [0, -0.011, -0.012, 0.006][max(0, j - 22)],
                )
            )
    for i in range(count):
        for j in range(25):
            a = i * 26 + j
            b = (i + 1) % count * 26 + j
            polys.append((a, a + 1, b + 1, b))
    mesh = bp.data.meshes.new("Hair cap")
    mesh.from_pydata(verts, [], polys)
    uv = mesh.uv_layers.new()
    for poly in mesh.polygons:
        i = poly.index // 25
        for idx in poly.loop_indices:
            col, row = divmod(mesh.loops[idx].vertex_index, 26)
            uv.data[idx].uv = (
                (count if i == count - 1 and col == 0 else col) / count,
                heights[col * 26 + row],
            )
    m = _hair_paint(drum)
    ob = bp.data.objects.new("Hair cap", mesh)
    parts.objects.link(ob)
    parent(finish(ob, m, 0, True), local)
    mod = ob.modifiers.new("Round edge", "SUBSURF")
    mod.levels = 1
    mod.render_levels = 1


def painted_head(parentObj, drum):
    face = group("Face", (0, 0, 0), parentObj)
    local = group("Center", (0, 0, 0.94), face)
    tails = []
    paint, express = _portrait(drum)
    skull = ball((0, -0.09, -0.063), (0.961, 0.865, 0.924), paint, local)
    uv = skull.data.uv_layers.active
    for lp in skull.data.loops:
        x, _, z = skull.data.vertices[lp.vertex_index].co
        uv.data[lp.index].uv = ((0.961 * x + 1) / 6, (0.924 * z - 0.063 + 1) / 4)
    _hair_cap(local, drum)
    if drum:
        for a in [-1, 1]:
            root = group("Tail", (a * 0.854, 0.087, 0.619), local)
            tails.append(root)
            ball((0, -0.066, 0.071), 0.17, pearl, root)
            path(
                [
                    (0, 0, 0.04),
                    (a * 0.326, 0.03, -0.05),
                    (a * 0.391, 0.09, -0.62),
                    (a * 0.536, 0.121, -1.17),
                    (a * 0.421, 0.086, -1.54),
                ],
                0.30,
                tail_material,
                root,
                [0.52, 0.94, 0.80, 0.68, 0.032],
            )
        pads(local)
    else:
        # Both crosses sit on her right temple, screen left from the front.
        for i in range(2):
            x = -(0.795 - i * 0.115)
            z = 0.431 + i * 0.207

            # Conform both crosses to the curved surface, even at grazing angles.
            def pin_point(dx, sign):
                px, pz = x + dx, z + dx * 0.94 * sign
                r = math.sqrt(1 - (px / 1.057) ** 2 - ((pz - 0.08) / 1.095) ** 2)
                return (px, -0.034 - 1.05 * r, pz)

            for sign in [-1, 1]:
                path(
                    [pin_point(dx, sign) for dx in (-0.1, -0.05, 0, 0.05, 0.1)],
                    0.023,
                    steelClip,
                    local,
                )
    return face, tails, express
