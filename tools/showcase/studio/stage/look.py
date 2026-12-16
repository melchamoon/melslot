"""Softer skin and cloth, readable irises and a whiter key for the loop backgrounds.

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
# Iris copies get a gradient: lighter below, darker above.
LOOK_IRIS = {
    "bottom": 1.2,
    "top": 0.7,
    "roughness": 0.35,
    "specular": 0.25,
    "emission": 0.12,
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

    # Irises get their own copies; Grape and Toffee stay shared elsewhere.
    eyes = [o for o in bpy.data.objects if o.type == "EMPTY" and o.name.startswith("Eye")]
    assert len(eyes) == 4, [o.name for o in eyes]
    irises = {}
    for e in eyes:
        for c in e.children:
            if c.type != "MESH" or not c.data.materials:
                continue
            m = c.data.materials[0]
            if m.name.split(".")[0] in ("Toffee", "Grape") and round(c.scale.x, 3) == 0.147:
                if m.name not in irises:
                    irises[m.name] = _look_iris(m)
                c.data.materials[0] = irises[m.name]
    assert len(irises) == 2, irises

    for name, (mm, rr, ee) in LOOK_MATERIALS.items():
        (m,) = family(name)
        setp(m, mm, rr, ee)
    for name, (mm, rr) in LOOK_HAIR.items():
        for m in family(name):
            setp(m, mm, rr)

    lights = sorted((o for o in bpy.data.objects if o.type == "LIGHT"), key=lambda o: o.name)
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


def _look_iris(src):
    m = src.copy()
    m.name = "Iris " + src.name
    nt = m.node_tree
    b = nt.nodes.get("Principled BSDF")
    col = tuple(b.inputs["Base Color"].default_value)[:3]
    coords = nt.nodes.new("ShaderNodeTexCoord")
    split = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    nt.links.new(coords.outputs["Generated"], split.inputs[0])
    nt.links.new(split.outputs["Z"], ramp.inputs[0])
    ramp.color_ramp.interpolation = "EASE"
    low, high = ramp.color_ramp.elements
    low.position, high.position = 0.2, 0.85
    low.color = tuple(min(1, c * LOOK_IRIS["bottom"]) for c in col) + (1,)
    high.color = tuple(c * LOOK_IRIS["top"] for c in col) + (1,)
    nt.links.new(ramp.outputs[0], b.inputs["Base Color"])
    nt.links.new(ramp.outputs[0], b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = LOOK_IRIS["emission"]
    b.inputs["Specular IOR Level"].default_value = LOOK_IRIS["specular"]
    b.inputs["Metallic"].default_value = 0
    b.inputs["Roughness"].default_value = LOOK_IRIS["roughness"]
    return m


_look_apply()
