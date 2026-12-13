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


greenTails = [dip(teal, 0.273), dip(pale, 0.304)]
greenFringe = [dip(teal, 0.13), dip(pale, 0.151)]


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


def pop(parentObj, drum):
    # local coordinates relative to base of neck
    face = group("Face", (0, 0, 0), parentObj)
    local = group("Center", (0, 0, 0.94), face)
    lightcolor = pale if drum else sky
    color = teal if drum else blue
    uniform = bubble if drum else coat
    ball((0, 0.142, 0.087), (1.064, 0.959, 1.135), color, local)
    ball((0, -0.09, -0.063), (0.961, 0.865, 0.924), skin, local)
    # slightly rounded jaw and ear piercings
    eyes = []
    tails = []
    for a in [-1, 1]:
        ball((a * 0.896, -0.15, -0.18), (0.172, 0.139, 0.261), skin, local)
        ball((a * 0.992, -0.271, -0.344), 0.053, golden, local)
        e = parent(
            ring((a * 1.009, -0.241, -0.478), 0.127, 0.021, golden, front), local
        )
        e.rotation_euler.z = a * 0.38
        eye = group("Eye", (a * 0.375, -0.879, -0.122), local)
        eye.rotation_euler[2] = a * 0.366
        eyes.append(eye)
        ball((0, 0, 0), (0.214, 0.042, 0.257), pearl, eye)
        ball((-a * 0.008, -0.036, 0.004), (0.168, 0.037, 0.235), ink, eye)
        ball(
            (-a * 0.008, -0.064, -0.024),
            (0.147, 0.026, 0.195),
            toffee if drum else sky,
            eye,
        )
        ball((-a * 0.008, -0.082, 0.025), (0.107, 0.015, 0.147), ink, eye)
        ball((-0.052, -0.104, 0.079), (0.062, 0.014, 0.068), white, eye)
        ball((0.047, -0.098, -0.108), (0.023, 0.012, 0.03), white, eye)
        ball((-0.018, -0.097, -0.181), (0.065, 0.011, 0.022), lightcolor, eye)
        path(
            [
                (-a * 0.228, -0.057, 0.062),
                (-a * 0.145, -0.063, 0.22),
                (a * 0.027, -0.069, 0.276),
                (a * 0.183, -0.059, 0.203),
                (a * 0.285, -0.032, 0.225),
            ],
            0.039,
            ink,
            eye,
            [0.16, 0.88, 1, 1, 0.05],
        )
        path(
            [
                (a * 0.184, -0.057, 0.132),
                (a * 0.259, -0.038, 0.141),
                (a * 0.282, -0.026, 0.16),
            ],
            0.018,
            ink,
            eye,
            [0.97, 0.86, 0.025],
        )
        path(
            [
                (-a * 0.176, 0.057, 0.409),
                (-a * 0.043, 0.076, 0.469),
                (a * 0.131, 0.086, 0.423),
            ],
            0.03,
            color,
            eye,
            [0.11, 0.95, 0.22],
        )
        cheek = ball((a * 0.581, -0.742, -0.335), (0.105, 0.012, 0.035), blush, local)
        cheek.rotation_euler = (0.32, 0, a * 0.62)
        # Framing locks taper at both temples
        for i in range(3):
            x = 0.67 + 0.116 * i
            path(
                [
                    (a * 0.26, -0.32, 0.79),
                    (a * (x - 0.13), -0.582, 0.661 - i * 0.06),
                    (a * (x + 0.061), -0.644 + i * 0.104, 0.028),
                    (a * (x + 0.168), -0.507 + i * 0.132, -0.591 - 0.08 * i),
                    (a * (0.796 + i * 0.071), -0.581 + i * 0.114, -0.734 - 0.094 * i),
                ],
                0.167 - i * 0.014,
                greenTails[int(i == 1)] if drum else (color if i != 1 else lightcolor),
                local,
                [0.42, 1.3, 1, 0.55, 0.02],
            )
        if drum:
            root = group("Tail", (a * 0.785, 0.15, 0.671), local)
            tails.append(root)

            for i in range(3):
                ball(
                    (a * (0.064 + 0.064 * i), -0.234 - 0.007 * i, 0.172 - 0.129 * i),
                    0.106,
                    pearl,
                    root,
                )
            for i in range(5):
                q = i * 0.15
                path(
                    [
                        (a * 0.06, 0, 0),
                        (a * 0.375, q - 0.21, 0.118 - q * 0.16),
                        (a * (0.53 + q * 0.27), q, -0.286),
                        (a * (0.68 - q * 0.33), q + 0.3, -1.111),
                        (a * (1.047 - q * 0.58), q + 0.56, -1.615 + 0.18 * q),
                        (a * (1.04 + q * 0.22), q + 0.37, -2.057 + q * 0.54),
                    ],
                    0.145,
                    greenTails[i % 2],
                    root,
                    [0.8, 1.49, 1.4, 1, 0.56, 0.026],
                )
            path(
                [
                    (a * 0.123, -0.18, 0.083),
                    (a * 0.367, -0.376, 0.16),
                    (a * 0.676, -0.254, -0.348),
                    (a * 0.758, -0.032, -0.966),
                    (a * 1.096, 0.235, -1.248),
                ],
                0.035,
                greenTails[0],
                root,
                [0.82, 0.6, 1, 0.8, 0.04],
            )
        else:
            for i in range(4):
                path(
                    [
                        (a * 0.705, 0.313, 0.488),
                        (a * (0.929 - i * 0.049), 0.377, 0.014),
                        (a * (0.864 - i * 0.067), 0.319, -0.596),
                        (a * (1.004 - i * 0.075), 0.385, -1.015 + i * 0.118),
                    ],
                    0.186,
                    lightcolor if i == 1 else color,
                    local,
                    [0.3, 1.14, 0.84, 0.013],
                )
    # Side-swept bangs, framed to keep both eyes uncovered
    for i in range(7):
        a = (i - 3) * 0.219
        y = math.sqrt(1 - a * a)
        path(
            [
                (a * 0.41, 0.11, 1.046 - a * a * 0.30),
                (a * 0.6, -0.47, 0.944 - a * a * 0.24),
                (a * 0.927 - 0.072, -y * 0.878, 0.587),
                (a * 0.97 + 0.015, -y * 0.972, 0.365 + abs(a) * 0.12),
                (a + 0.126, -y * 0.941, 0.194 + abs(a) * 0.11 + 0.1 * (i % 2)),
            ],
            0.152,
            greenFringe[int(i % 3 == 0)] if drum else (color if i % 3 else lightcolor),
            local,
            [0.97, 1.37, 1.19, 0.73, 0.018],
        )
    # mouth and teeth
    # happy open mouth on a curve, local smile and teeth
    mouth = group("Smile", (0, -0.878, -0.44), local)
    mouth.rotation_euler.x = 0.432

    def grin(coords, m, y):
        v = [(x, y, z) for x, z in coords]
        mesh = bp.data.meshes.new("Smile")
        mesh.from_pydata(v, [], [tuple(range(len(v)))])
        mesh.update()
        obj = bp.data.objects.new("Mouth", mesh)
        parts.objects.link(obj)
        obj.parent = mouth
        obj.modifiers.new("Vinyl", "SOLIDIFY").thickness = 0.009
        return finish(obj, m, 0.003)

    grin(
        [
            (-0.184, 0.069),
            (-0.165, 0.08),
            (-0.08, 0.064),
            (0, 0.06),
            (0.08, 0.064),
            (0.165, 0.08),
            (0.184, 0.069),
            (0.15, -0.013),
            (0.104, -0.092),
            (0.051, -0.128),
            (0, -0.138),
            (-0.065, -0.123),
            (-0.108, -0.089),
            (-0.159, 0.008),
        ],
        plum,
        -0.018,
    )
    grin(
        [
            (-0.158, 0.065),
            (-0.075, 0.051),
            (0, 0.047),
            (0.075, 0.051),
            (0.158, 0.065),
            (0.119, 0.029),
            (0.074, 0.018),
            (0, 0.014),
            (-0.083, 0.018),
            (-0.119, 0.029),
        ],
        pearl,
        -0.031,
    )
    grin(
        [
            (-0.095, -0.093),
            (-0.051, -0.069),
            (0, -0.061),
            (0.054, -0.07),
            (0.092, -0.092),
            (0.044, -0.123),
            (0, -0.126),
            (-0.048, -0.119),
        ],
        tongue,
        -0.037,
    )
    ball((0, -0.934, -0.291), (0.026, 0.029, 0.019), skin, local)
    if drum:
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
    return face, eyes, tails, mouth
