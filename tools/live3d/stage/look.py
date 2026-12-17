"""Softer skin and cloth, a whiter key for the loop backgrounds.

Built from session.py once the stage exists, so it only touches the drum,
guitar and duo loops. Functions keep their names out of the shared build dict.
"""

# (metallic, roughness, emission strength or None to keep)
LOOK_MATERIALS = {
    "Porcelain": (0.0, 0.58, 0.03),
    "Peach": (0.0, 0.55, 0.25),
    "Hoodie": (0.0, 0.55, None),
    "Bubblegum": (0.0, 0.55, None),
}
# Hair, including the copies dip() made for the green-to-pink tips.
LOOK_HAIR = {
    "Green soda": (0.02, 0.42),
    "Iced soda": (0.02, 0.42),
    "Blueberry": (0.03, 0.42),
    "Grape": (0.03, 0.42),
}
# Front left, front right and top lights, in creation order.
LOOK_LIGHTS = {
    0: {"energy": 520, "color": (0.82, 0.91, 1)},
    1: {"color": (1, 0.85, 0.8)},
    2: {"energy": 450},
}
LOOK_GLOW = 0.42


def _look_apply():
    import bpy

    mats = bpy.data.materials

    def bsdf(m):
        return m.node_tree.nodes.get("Principled BSDF")

    def setp(m, metallic=None, roughness=None, emission=None):
        b = bsdf(m)
        if metallic is not None:
            b.inputs["Metallic"].default_value = metallic
        if roughness is not None:
            b.inputs["Roughness"].default_value = roughness
        if emission is not None:
            b.inputs["Emission Strength"].default_value = emission

    def family(base):
        found = [
            m
            for m in mats
            if m.name == base
            or (m.name.startswith(base + ".") and m.name[len(base) + 1 :].isdigit())
        ]
        assert found, base
        return found

    # The guitar's red top and headstock keep their painted gloss.
    (gum,) = family("Bubblegum")
    paint = gum.copy()
    paint.name = "Guitar paint"
    painted = 0
    for o in bpy.data.objects["Solo"].children:
        for i, m in enumerate(getattr(o.data, "materials", ())):
            if m == gum:
                o.data.materials[i] = paint
                painted += 1
    assert painted == 2, painted

    for name, (mm, rr, ee) in LOOK_MATERIALS.items():
        (m,) = family(name)
        setp(m, mm, rr, ee)
    for name, (mm, rr) in LOOK_HAIR.items():
        for m in family(name):
            setp(m, mm, rr)

    lights = sorted(
        (o for o in bpy.data.objects if o.type == "LIGHT"), key=lambda o: o.name
    )
    assert len(lights) == 7
    assert [round(o.data.energy) for o in lights[:5]] == [594, 484, 510, 1360, 1580]
    for i, spec in LOOK_LIGHTS.items():
        if "energy" in spec:
            lights[i].data.energy = spec["energy"]
        if "color" in spec:
            lights[i].data.color = spec["color"]
    tree = bpy.context.scene.compositing_node_group
    glare = next(n for n in tree.nodes if n.bl_idname == "CompositorNodeGlare")
    glare.inputs["Strength"].default_value = LOOK_GLOW


def _cel_apply(m, kind):
    tree = m.node_tree
    new, link = tree.nodes.new, tree.links.new
    bs = tree.nodes.get("Principled BSDF")
    out = tree.nodes.get("Material Output")
    normal = new("ShaderNodeNewGeometry")
    dot = new("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    link(normal.outputs["Normal"], dot.inputs[0])
    dot.inputs[1].default_value = (
        (-0.10, -0.966, 0.237) if kind == "skin" else (-0.313, -0.815, 0.488)
    )
    ramp = new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    link(dot.outputs["Value"], ramp.inputs[0])
    stops = {
        "skin": [
            (0, (0.76, 0.53, 0.59)),
            (0.10, (1.08, 0.84, 0.83)),
            (0.275, (1.37, 1.16, 1.15)),
        ],
        "mint": [
            (0, (0.40, 0.29, 0.54)),
            (0.21, (0.76, 0.76, 0.88)),
            (0.56, (1.23, 1.20, 1.26)),
        ],
        "blue": [
            (0, (0.40, 0.34, 0.61)),
            (0.31, (1.03, 1.02, 1.29)),
            (0.72, (2.2, 2.05, 2.1)),
        ],
        "cloth": [
            (0, (0.34, 0.27, 0.45)),
            (0.25, (0.75, 0.69, 0.82)),
            (0.63, (1.22, 1.14, 1.22)),
        ],
    }[kind]
    colors = ramp.color_ramp.elements
    colors.remove(colors[1])
    for i, (pos, c) in enumerate(stops):
        e = colors.new(pos) if i else colors[0]
        e.color = (*c, 1)
    multiply = new("ShaderNodeMixRGB")
    multiply.blend_type = "MULTIPLY"
    multiply.inputs[0].default_value = 1
    base = bs.inputs["Base Color"]
    if base.is_linked:
        link(base.links[0].from_socket, multiply.inputs[1])
    else:
        multiply.inputs[1].default_value = base.default_value
    link(ramp.outputs[0], multiply.inputs[2])
    emission = new("ShaderNodeEmission")
    link(multiply.outputs[0], emission.inputs[0])
    weight = new("ShaderNodeMath")
    weight.operation = "MULTIPLY"
    weight.inputs[1].default_value = 0.56
    rays = new("ShaderNodeLightPath")
    link(rays.outputs["Is Camera Ray"], weight.inputs[0])
    mix = new("ShaderNodeMixShader")
    link(weight.outputs[0], mix.inputs[0])
    link(bs.outputs[0], mix.inputs[1])
    link(emission.outputs[0], mix.inputs[2])
    link(mix.outputs[0], out.inputs[0])


_look_apply()
for _material in list(bp.data.materials):
    _kind = {
        "Porcelain": "skin",
        "Green soda": "mint",
        "Iced soda": "mint",
        "Blueberry": "blue",
        "Grape": "blue",
        "Hoodie": "cloth",
        "Bubblegum": "cloth",
        "Jacket": "cloth",
        "Sleeve": "cloth",
        "Boot": "cloth",
        "Sneaker": "cloth",
    }.get(_material.name.split(".")[0])
    if _kind and _material.users:
        _cel_apply(_material, _kind)
