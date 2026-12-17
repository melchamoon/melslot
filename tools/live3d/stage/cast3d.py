import bpy
import math
import random
from mathutils import Vector, Euler
from math import pi, radians, cos, sin

bp = bpy
# An empty factory file avoids embedding Blender's local brush-library path.
bp.ops.wm.read_factory_settings(use_empty=True)
sc = bp.context.scene
sc.world = bp.data.worlds.new("World")
layer = bp.data.collections.new("Collection")
sc.collection.children.link(layer)
view = bp.context.view_layer
view.active_layer_collection = view.layer_collection.children[layer.name]
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = 18
sc.cycles.max_bounces = 5
sc.cycles.diffuse_bounces = 2
sc.cycles.glossy_bounces = 3
sc.cycles.use_denoising = True
sc.render.use_persistent_data = True
sc.render.resolution_x = 1024
sc.render.resolution_y = 512
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "PNG"
sc.render.fps = 30
sc.world.color = (0.004, 0.003, 0.015)
sc.world.use_nodes = True
sc.world.node_tree.nodes.get("Background").inputs[0].default_value = (
    0.032,
    0.014,
    0.08,
    1,
)
sc.world.node_tree.nodes.get("Background").inputs[1].default_value = 0.36
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
random.seed(29)

# Keep in-progress geometry detached while running Blender operators. Otherwise
# creating each rivet evaluates every bevel and curve that preceded it.
parts = bpy.data.collections.new("Assembly")
destination = {}


def stage_object():
    ob = bp.context.object
    (collection,) = ob.users_collection
    destination[ob] = collection
    parts.objects.link(ob)
    collection.objects.unlink(ob)
    return ob


def mount_scene():
    for ob in parts.objects:
        destination.get(ob, sc.collection).objects.link(ob)
    bp.data.collections.remove(parts)


def mat(name, color, m=0, r=0.32, power=0):
    a = bp.data.materials.new(name)
    a.use_nodes = True
    bs = a.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (*color, 1)
    bs.inputs["Metallic"].default_value = m
    bs.inputs["Roughness"].default_value = r
    if power:
        bs.inputs["Emission Color"].default_value = (*color, 1)
        bs.inputs["Emission Strength"].default_value = power
    return a


black = mat("Obsidian", (0.008, 0.01, 0.03), 0.32, 0.24)
head = mat("Velvet", (0.009, 0.006, 0.018), 0.18, 0.48)
steel = mat("Chrome", (0.69, 0.78, 0.95), 0.94, 0.17)
gold = mat("Cymbal", (0.93, 0.52, 0.093), 0.86, 0.28)
deep = mat("Stage", (0.028, 0.014, 0.068), 0.68, 0.24)
shell = mat("Sakura", (0.66, 0.006, 0.126), 0.63, 0.19)
violet = mat("Ube", (0.28, 0.01, 0.67), 0.7, 0.21)
mint = mat("Laser", (0.01, 0.93, 1), 0.2, 0.23, 3.8)
pink = mat("Rose", (1, 0.006, 0.20), 0.3, 0.25, 5)
purple = mat("UV", (0.42, 0.015, 1), 0.3, 0.22, 3.6)
orange = mat("Amber", (1, 0.42, 0.013), 0.37, 0.25, 4.4)
white = mat("White", (1, 0.93, 0.84), 0.16, 0.18, 6)


def finish(ob, material, bev=0, smooth=False):
    ob.data.materials.append(material)
    if smooth:
        for f in ob.data.polygons:
            f.use_smooth = True
    if bev:
        mod = ob.modifiers.new("Soft edge", "BEVEL")
        mod.width = bev
        mod.segments = 3
        mod.harden_normals = True
    return ob


def cube(pos, scale, m, bev=0.01):
    bp.ops.mesh.primitive_cube_add(size=1, location=pos)
    ob = stage_object()
    for v in ob.data.vertices:
        for a in range(3):
            v.co[a] *= scale[a]
    return finish(ob, m, bev)


def cylinder(pos, r, d, m, rot=(0, 0, 0), bev=0.008, num=48):
    bp.ops.mesh.primitive_cylinder_add(
        vertices=num, radius=r, depth=d, location=pos, rotation=rot
    )
    ob = finish(stage_object(), m, bev)
    for f in ob.data.polygons:
        if len(f.vertices) == 4:
            f.use_smooth = True
    return ob


def rod(a, b, r, m):
    v = Vector(b) - Vector(a)
    return cylinder(
        (Vector(a) + Vector(b)) * 0.5,
        r,
        v.length,
        m,
        v.to_track_quat("Z", "Y").to_euler(),
        min(0.004, r * 0.2),
        16,
    )


def ring(pos, r, t, m, rot=(0, 0, 0)):
    bp.ops.mesh.primitive_torus_add(
        major_radius=r,
        minor_radius=t,
        major_segments=80,
        minor_segments=10,
        location=pos,
        rotation=rot,
    )
    return finish(stage_object(), m, 0, True)


def light(pos, tgt, power, color, size=2):
    bp.ops.object.light_add(type="AREA", location=pos)
    ob = stage_object()
    ob.data.energy = power
    ob.data.color = color
    ob.data.shape = "DISK"
    ob.data.size = size
    ob.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    return ob


front = (pi / 2, 0, 0)


def star(pos, r, m):
    verts = [
        (
            r * sin(j * pi / 5) * (0.46 if j % 2 else 1),
            0,
            r * cos(j * pi / 5) * (0.46 if j % 2 else 1),
        )
        for j in range(10)
    ]
    mesh = bp.data.meshes.new("Star")
    mesh.from_pydata(verts, [], [tuple(range(10))])
    mesh.update()
    obj = bp.data.objects.new("Star", mesh)
    parts.objects.link(obj)
    obj.location = pos
    obj.modifiers.new("Body", "SOLIDIFY").thickness = 0.02
    return finish(obj, m, 0.008)


bp.ops.object.camera_add()
cam = stage_object()
sc.camera = cam


def camera(pos, target, roll, lens):
    cam.location = pos
    cam.rotation_euler = (
        (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    )
    cam.rotation_euler.rotate_axis("Z", radians(roll))
    cam.data.lens = lens


# Sculpted vinyl concert miniatures. Facing audience toward negative Y.
def group(name, pos=(0, 0, 0), parent=None):
    o = bp.data.objects.new(name, None)
    parts.objects.link(o)
    o.location = pos
    o.parent = parent
    return o


def parent(ob, p):
    ob.parent = p
    return ob


def ball(pos, r, m, p=None):
    bp.ops.mesh.primitive_uv_sphere_add(
        segments=40, ring_count=24, radius=1, location=pos
    )
    ob = finish(stage_object(), m, 0, True)
    ob.scale = r if isinstance(r, (tuple, list)) else (r,) * 3
    return parent(ob, p)


def path(coords, rad, m, p=None, weight=None):
    c = bp.data.curves.new("Ribbon", "CURVE")
    c.dimensions = "3D"
    c.resolution_u = 12
    c.bevel_depth = rad
    c.bevel_resolution = 5
    c.use_fill_caps = True
    spline = c.splines.new("BEZIER")
    spline.bezier_points.add(len(coords) - 1)
    for i, (co, pt) in enumerate(zip(coords, spline.bezier_points)):
        pt.co = co
        pt.handle_left_type = pt.handle_right_type = "AUTO"
        if weight:
            pt.radius = weight[i]
    ob = bp.data.objects.new("Ribbon", c)
    parts.objects.link(ob)
    c.materials.append(m)
    return parent(ob, p)


skin = mat("Porcelain", (0.99, 0.592, 0.424), 0.02, 0.52, 0.06)
blush = mat("Peach", (0.98, 0.30, 0.26), 0.09, 0.33, 0.02)
plum = mat("Singing", (0.109, 0.012, 0.038), 0, 0.48)
tongue = mat("Candy", (0.99, 0.11, 0.21), 0, 0.45)
ink = mat("Ink", (0.002, 0.001, 0.008), 0.04, 0.31)
pearl = mat("Pearl", (0.95, 0.96, 1), 0.12, 0.27, 0.16)
teal = mat("Green soda", (0.255, 0.655, 0.185), 0.065, 0.38)
pale = mat("Iced soda", (0.365, 0.745, 0.282), 0.074, 0.38)
blue = mat("Blueberry", (0.013, 0.026, 0.069), 0.136, 0.349)
sky = mat("Grape", (0.026, 0.09, 0.28), 0.09, 0.32)
lemon = mat("Citron", (0.67, 1, 0.064), 0.38, 0.29, 0.65)
golden = mat("Clip", (0.91, 0.48, 0.032), 0.69, 0.2)
coat = mat("Hoodie", (0.016, 0.114, 0.362), 0.08, 0.43)
bubble = mat("Bubblegum", (0.72, 0.073, 0.06), 0.091, 0.389)
glass = mat("Goggles", (0.076, 0.006, 0.118), 0.78, 0.092)
umber = mat("Maple", (0.77, 0.429, 0.118), 0.12, 0.34)

toffee = mat("Toffee", (0.258, 0.071, 0.018), 0.077, 0.33)
gum = mat("Rubber", (0.042, 0.048, 0.06), 0.137, 0.498)
trim = mat("Ebony", (0.01, 0.014, 0.02), 0.25, 0.314)
steelClip = mat("Hairpin", (0.636, 0.72, 0.86), 0.64, 0.3)


def dip(m, t):
    o = m.copy()
    n = o.node_tree.nodes
    link = o.node_tree.links.new
    bs = n.get("Principled BSDF")
    v = n.new("ShaderNodeTexCoord")
    split = n.new("ShaderNodeSeparateXYZ")
    ramp = n.new("ShaderNodeValToRGB")
    link(v.outputs["Generated"], split.inputs[0])
    link(split.outputs["Z"], ramp.inputs[0])
    ramp.color_ramp.interpolation = "EASE"
    p, q = ramp.color_ramp.elements
    p.color = (0.97, 0.35, 0.66, 1)
    q.color = bs.inputs["Base Color"].default_value
    p.position = t - 0.058
    q.position = t + 0.14
    link(ramp.outputs[0], bs.inputs["Base Color"])
    return o


tail_material = dip(teal, 0.273)


def quarter(pos, size, h, m, p):
    arc = [(-0.192, -0.192)] + [
        (-0.192 + size * cos(i * pi / 64), -0.192 + size * sin(i * pi / 64))
        for i in range(33)
    ]
    n = len(arc)
    verts = [(x, y, q * h * 0.5) for q in (-1, 1) for x, y in arc]
    mesh = bp.data.meshes.new("Quarter disc")
    walls = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    mesh.from_pydata(
        verts, [], [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + walls
    )
    mesh.update()
    o = bp.data.objects.new("Hat", mesh)
    parts.objects.link(o)
    o.location = pos
    o.parent = p
    return finish(o, m, min(0.028, h * 0.41))


def pads(local):
    snare = group("Snare", (-0.466, -0.695, 0.932), local)
    snare.rotation_euler = (0.923, -0.402, -0.227)
    parent(cylinder((0, 0, 0), 0.294, 0.111, trim, bev=0.023), snare)
    parent(cylinder((0, 0, 0.054), 0.249, 0.019, gum), snare)
    parent(ring((0, 0, 0.063), 0.269, 0.013, trim), snare)
    parent(ring((0, 0, -0.039), 0.274, 0.01, steelClip), snare)
    hat = group("Quarter hat", (0.475, -0.72, 0.914), local)
    hat.rotation_euler = (0.91, 0.417, -0.094)
    quarter((0, 0, 0.0), 0.51, 0.118, trim, hat)
    quarter((0.026, 0.026, 0.054), 0.441, 0.029, gum, hat)
    parent(cylinder((-0.083, -0.083, 0.073), 0.041, 0.017, trim), hat)
