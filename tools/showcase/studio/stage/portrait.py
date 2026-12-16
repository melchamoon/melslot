"""Paint the loop performers' expressions and hair in local coordinates."""

import numpy as np


def _paint_image(name, pixels):
    # Keep the packed PNG self-contained, including after the studio is moved.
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
                (0.47, 0.146, 0.031) if drum else (0.036, 0.228, 0.46),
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
            (a < 0.127) & (abs(y - (-0.409 + 0.054 * (a / 0.127) ** 2)) < 0.016), outline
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
    N = 1024
    t, u = np.mgrid[0 : 1 : complex(N), -pi : pi : complex(N)]
    data = np.ones((N, N, 4), dtype=np.float32)
    rgb = data[:, :, :3]
    rgb[:] = (0.278, 0.682, 0.214) if drum else (0.012, 0.026, 0.082)
    wave = u + 0.28 * (t - 0.5) ** 2 + (0.06 if drum else 0.22) * t
    flow = np.cos(13 * wave + 0.46 * np.sin(6 * wave))
    rgb[:] *= (0.95 + 0.053 * flow)[:, :, None]
    rgb[:] *= (
        1 - 0.20 * np.clip((-flow - 0.68) / 0.32, 0, 1) * np.clip((t - 0.67) * 5, 0, 1)
    )[:, :, None]
    for c, w in [
        (-0.65, 0.165),
        (-0.36, 0.075),
        (-0.155, 0.098),
        (0.145, 0.18),
        (0.429, 0.063),
    ]:
        center = 0.603 - 0.042 * np.cos(4 * u) + 0.05 * u
        mask = ((u - c) / w) ** 2 + ((t - center) / (0.016 + w * 0.072)) ** 2 < 1
        rgb[mask] = (0.493, 0.89, 0.39) if drum else (0.064, 0.125, 0.289)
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
    verts = []
    polys = []
    count = 144
    for i in range(count):
        phi = 2 * pi * i / count - pi
        a = abs(phi)
        q = min(1, max(0, (a - 0.68) / 0.32))
        q = q * q * (3 - 2 * q)
        z = (
            0.259 + 0.10 * (abs(sin(phi * 6 + 0.3))) ** 3
            if drum
            else 0.235
            + 0.114 * sin(4 * phi + 0.9) ** 2
            - 0.084 * sin(4 * phi)
            + 0.049 * abs(sin(phi * 8 + 0.4))
        ) * (1 - q) + (-0.606 if drum else -0.89) * q
        end = math.acos((z - 0.08) / 1.095)
        for j in range(26):
            t = 0.002 + (end - 0.002) * min(1, j / 22)
            r = sin(t)
            if not drum and t > 1.6:
                r = 1 - 0.077 * (t - 1.6)
            r *= [1, 0.987, 0.953, 0.875][max(0, j - 22)]
            verts.append(
                (
                    1.057 * r * sin(phi),
                    -0.007 - 1.05 * r * cos(phi),
                    0.08 + 1.095 * cos(t) + [0, -0.019, -0.023, 0.006][max(0, j - 22)],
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
                row / 25,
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
                    (a * 0.429, 0.09, -0.62),
                    (a * 0.59, 0.121, -1.21),
                    (a * 0.795, 0.109, -1.39),
                ],
                0.30,
                tail_material,
                root,
                [0.52, 1, 1, 0.61, 0.048],
            )
        pads(local)
    else:
        for i in range(2):
            x = 0.795 - i * 0.115
            z = 0.431 + i * 0.207
            y = -0.809
            for sign in [-1, 1]:
                path(
                    [
                        (x - 0.1, y - 0.1, z - 0.094 * sign),
                        (x, y, z),
                        (x + 0.1, y + 0.082, z + 0.094 * sign),
                    ],
                    0.023,
                    steelClip,
                    local,
                )
    return face, tails, express
