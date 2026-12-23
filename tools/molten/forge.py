"""Model, render and finish molten metal title pieces. Blender runs this file."""

import json
import math
from pathlib import Path
import re
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.geometry import delaunay_2d_cdt
import numpy as np

sys.path.append(str(Path(__file__).resolve().parent))
from letters import FINISHES, LETTERS, PIECES

UNIT = 0.01
# SVG's rule for sharp corners: a longer miter is cut off straight.
MITER_LIMIT = 2.6
# A notch narrower than this turns the rounded edge of the metal inside out.
NOTCH = 6
# The face rises at 45 degrees behind the lip and is nearly flat from there.
SLOPE = ([0, 14, 60], [0, 14, 15])
GRID = 2
MARGIN = 24


# ---- outlines ----


def contours(letters, setup):
    """Place letters in front of the camera as lists of points, y downwards."""
    lean = math.tan(math.radians(setup["slant"]))
    found = []
    for offset, name in letters.items():
        for path in LETTERS[name].split("Z")[:-1]:
            x = y = 0
            points = []
            for command, numbers in re.findall(r"([MLHV])([-\d. ]+)", path):
                values = [float(n) for n in numbers.split()]
                x = values[0] if command != "V" else x
                y = values[-1] if command != "H" else y
                points.append((offset + x - lean * y, y))
            found.append(np.array(points) * setup["scale"] + setup["origin"])
    return found


def area(points):
    """Twice the signed area, positive when the points run counterclockwise."""
    x, y = np.transpose(points)
    return x @ np.roll(y, -1) - y @ np.roll(x, -1)


def stroke(points, reach):
    """Convex pieces of a mitred stroke: each edge as a strip, each corner as a wedge."""
    pieces = []
    after = np.roll(points, -1, 0)
    along = after - points
    along /= np.linalg.norm(along, axis=1)[:, None]
    side = np.stack([-along[:, 1], along[:, 0]], 1) * reach
    for a, b, s, t in zip(points, after, side, np.roll(side, -1, 0)):
        pieces.append([a + s, b + s, b - s, a - s])
        middle = (s + t) / 2
        length = np.linalg.norm(middle)
        if np.allclose(s, t):
            continue
        # The outside of the bend; the strips already cover the inside.
        turn = -1 if s[0] * t[1] - s[1] * t[0] > 0 else 1
        wedge = [b, b + turn * s, b + turn * t]
        if reach <= MITER_LIMIT * length:
            wedge.insert(2, b + turn * middle * (reach / length) ** 2)
        pieces.append(wedge)
    return pieces


def trim(loop, keep):
    """Drop the points that keep rejects, given each point with its neighbours."""
    around = zip([loop[-1], *loop], loop, [*loop[1:], loop[0]]) if loop else ()
    return [b for a, b, c in around if keep(a, b, c)]


def bends(a, b, c):
    return abs((b - a).normalized().cross((c - b).normalized())) > 1e-3


def grow(shape, reach):
    """Outline of the even-odd shape after a stroke, joined where letters meet."""
    faces = [list(points) for points in shape]
    if reach:
        for points in shape:
            faces += stroke(points, reach)
    # The triangulation finds the inside only of counterclockwise faces.
    faces = [face if area(face) > 0 else face[::-1] for face in faces]
    corners = [Vector(point) for face in faces for point in face]
    starts = np.cumsum([0] + [len(face) for face in faces])
    index = [list(range(a, b)) for a, b in zip(starts, starts[1:])]
    points, _, cells, _, _, owners = delaunay_2d_cdt(corners, [], index, 0, 1e-4)
    edges = {}
    for cell, owner in zip(cells, owners):
        letters = sum(face < len(shape) for face in owner)
        if letters % 2 or letters < len(owner):
            for a, b in zip(cell, [*cell[1:], cell[0]]):
                if edges.get(b) and a in edges[b]:
                    edges[b].remove(a)
                else:
                    edges.setdefault(a, []).append(b)
    loops = []
    while any(edges.values()):
        first = at = next(a for a, ends in edges.items() if ends)
        loop = []
        while edges.get(at):
            loop.append(points[at])
            at = edges[at].pop()
            if at == first:
                break
        # The triangulation leaves points on straight runs.
        loop = trim(loop, bends)
        loop = trim(loop, lambda a, _, c: (c - a).length > NOTCH)
        loops.append(trim(loop, bends))
    return [loop for loop in loops if loop]


def depth(shape, x, y):
    """Distance from the outline, negative outside the even-odd shape."""
    nearest = np.full(x.shape, np.inf)
    inside = np.zeros(x.shape, bool)
    for points in shape:
        for (ax, ay), (bx, by) in zip(points, np.roll(points, -1, 0)):
            dx, dy = bx - ax, by - ay
            t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
            nearest = np.minimum(nearest, np.hypot(x - ax - t * dx, y - ay - t * dy))
            if dy:
                inside ^= ((ay > y) != (by > y)) & (x < ax + (y - ay) * dx / dy)
    return np.where(inside, nearest, -nearest)


# ---- meshes ----


def solid(loops, extrude, bevel, detail):
    """Extrude outlines with a rounded edge. A loop inside another is a hole."""
    curve = bpy.data.curves.new("solid", "CURVE")
    curve.dimensions = "2D"
    curve.fill_mode = "BOTH"
    curve.extrude = extrude * UNIT
    curve.bevel_depth = bevel * UNIT
    curve.bevel_resolution = detail
    for loop in loops:
        spline = curve.splines.new("POLY")
        spline.points.add(len(loop) - 1)
        for point, (x, y) in zip(spline.points, loop):
            point.co = (x * UNIT, -y * UNIT, 0, 1)
        spline.use_cyclic_u = True
    source = bpy.data.objects.new("solid", curve)
    mesh = bpy.data.meshes.new_from_object(source)
    bpy.data.objects.remove(source)
    return mesh


def relief(shape):
    """The burning face: a chamfer behind the lip and an almost flat top."""
    corners = np.concatenate(shape)
    low = np.floor(corners.min(0) / GRID) - 2
    high = np.ceil(corners.max(0) / GRID) + 2
    x, y = np.meshgrid(
        np.arange(low[0], high[0]) * GRID, np.arange(low[1], high[1]) * GRID
    )
    distance = depth(shape, x, y)
    height = np.interp(distance, *SLOPE)
    for _ in range(2):
        height = sum(
            (np.roll(height, *shift) for shift in ((1, 0), (-1, 0), (1, 1), (-1, 1))),
            height,
        )
        height = height / 5
    used = distance > -0.6 * GRID
    whole = used[:-1, :-1] & used[1:, :-1] & used[1:, 1:] & used[:-1, 1:]
    index = np.arange(x.size).reshape(x.shape)
    faces = np.stack(
        [index[:-1, :-1], index[1:, :-1], index[1:, 1:], index[:-1, 1:]], -1
    )[whole]
    kept, faces = np.unique(faces, return_inverse=True)
    points = np.stack([x, -y, height], -1).reshape(-1, 3)[kept] * UNIT
    mesh = bpy.data.meshes.new("face")
    mesh.from_pydata(points.tolist(), [], faces.reshape(-1, 4).tolist())
    return mesh


def place(mesh, material, setup, z, parent):
    """Flare the ends of the title, shade the mesh and hang it on the tilted root."""
    points = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", points)
    points = points.reshape(-1, 3)
    reach = points[:, 0] / (setup["size"][0] / 2 * UNIT)
    points[:, 1] *= 1 + setup["flare"] * reach**2
    mesh.vertices.foreach_set("co", points.ravel())
    mesh.materials.clear()
    mesh.materials.append(material)
    mesh.polygons.foreach_set("use_smooth", np.ones(len(mesh.polygons), bool))
    mesh.set_sharp_from_angle(angle=math.radians(35))
    mesh.update()
    part = bpy.data.objects.new(mesh.name, mesh)
    part.location.z = z * UNIT
    part.parent = parent
    bpy.context.collection.objects.link(part)
    return part


# ---- materials and light ----


def linear(color):
    """Blender's scene-linear value of a CSS colour."""
    channels = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return (
        *(
            c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
            for c in channels
        ),
        1,
    )


def shader(name, **inputs):
    material = bpy.data.materials.new(name)
    nodes = material.node_tree.nodes
    surface = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    for key, value in inputs.items():
        surface.inputs[key.replace("_", " ")].default_value = value
    return material, nodes, material.node_tree.links, surface


def metal(color, roughness):
    return shader(
        "metal", Base_Color=linear(color), Metallic=1, Roughness=roughness
    )[0]


def burning(finish, scale):
    """Noise read as temperature: coloured by the ramp, lit from within, embossed."""
    material, nodes, links, surface = shader(
        "burning",
        Roughness=0.35,
        Emission_Strength=0.95,
        Coat_Weight=finish["coat"],
        Coat_Roughness=0.05,
        Coat_IOR=1.6,
    )
    position = nodes.new("ShaderNodeTexCoord").outputs["Object"]
    noise = nodes.new("ShaderNodeTexNoise")
    for key, value in {
        "Scale": scale,
        "Detail": 9,
        "Roughness": 0.62,
        "Distortion": 1.8,
    }.items():
        noise.inputs[key].default_value = value
    links.new(position, noise.inputs["Vector"])
    axes = nodes.new("ShaderNodeSeparateXYZ")
    links.new(position, axes.inputs[0])
    heat = nodes.new("ShaderNodeMapRange")
    for key, value in zip(
        ("From Min", "From Max", "To Min", "To Max"), (-1.6, 1.6, *finish["heat"])
    ):
        heat.inputs[key].default_value = value
    links.new(axes.outputs["Y"], heat.inputs["Value"])
    total = nodes.new("ShaderNodeMath")
    links.new(noise.outputs[0], total.inputs[0])
    links.new(heat.outputs[0], total.inputs[1])
    ramp = nodes.new("ShaderNodeValToRGB")
    stops = ramp.color_ramp.elements
    stops.remove(stops[-1])
    stops[0].position, color = finish["flames"][0]
    stops[0].color = linear(color)
    for position, color in finish["flames"][1:]:
        stops.new(position).color = linear(color)
    links.new(total.outputs[0], ramp.inputs[0])
    links.new(ramp.outputs[0], surface.inputs["Base Color"])
    links.new(ramp.outputs[0], surface.inputs["Emission Color"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.5
    bump.inputs["Distance"].default_value = 0.08
    links.new(noise.outputs[0], bump.inputs["Height"])
    links.new(bump.outputs[0], surface.inputs["Normal"])
    return material


def flat(value):
    """Plain grey for the mask of the metal rim."""
    material, nodes, links, _ = shader("flat")
    nodes.clear()
    light = nodes.new("ShaderNodeEmission")
    light.inputs["Color"].default_value = (value, value, value, 1)
    output = nodes.new("ShaderNodeOutputMaterial")
    links.new(light.outputs[0], output.inputs["Surface"])
    return material


def ease(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def panel(x, y, left, right, bottom, top):
    """A softbox with soft edges, each given as (from, to) in degrees."""
    return (
        ease(*left, x) * (1 - ease(*right, x)) * ease(*bottom, y) * (1 - ease(*top, y))
    )


def room(kind):
    """What the metal mirrors: a dark floor, a bright horizon and softboxes."""
    x = np.linspace(-180, 180, 1536)[None, :]
    y = np.linspace(-90, 90, 768)[:, None]
    if kind == "gold":
        horizon = np.interp(
            y,
            [-90, -50, -16, -3, 0, 6, 20, 45, 90],
            [0.16, 0.1, 0.05, 0.1, 1.7, 1.2, 0.55, 0.3, 0.55],
        )
        lights = [
            ((1, 0.93, 0.82), horizon),
            (
                (5, 4.85, 4.5),
                panel(x, y, (-70, -60), (-14, -4), (24, 30), (50, 56))
                + panel(x, y, (18, 28), (76, 86), (24, 30), (50, 56)),
            ),
            (
                (1.4, 1.12, 0.7),
                panel(x, y, (-60, -40), (40, 60), (-52, -44), (-30, -22)),
            ),
        ]
        sides, spread, power = 128, ease(-40, 0, y), 3.2
    else:
        horizon = np.interp(
            y,
            [-90, -40, -12, -1, 1, 9, 30, 60, 90],
            [0.35, 0.16, 0.05, 0.04, 2.1, 1.35, 0.62, 0.3, 0.22],
        )
        lights = [
            ((0.8, 0.92, 1), horizon),
            (
                (4.6, 4.6, 4.6),
                panel(x, y, (-80, -66), (-20, -8), (30, 35), (52, 58))
                + panel(x, y, (12, 24), (70, 84), (30, 35), (52, 58)),
            ),
            ((0.385, 0.605, 1.1), ease(-60, -48, y) * (1 - ease(-32, -22, y))),
        ]
        sides, spread, power = 120, 1, 2.6
    for side in (-sides, sides):
        glow = np.exp(-(((x - side) / 14) ** 2)) * spread
        lights.append(((power, power, power), glow))
    pixels = np.ones((y.size, x.size, 4), np.float32)
    pixels[..., :3] = sum(light[..., None] * np.array(color) for color, light in lights)
    image = bpy.data.images.new("room", x.size, y.size, float_buffer=True)
    image.colorspace_settings.name = "Linear Rec.709"
    image.pixels.foreach_set(pixels.ravel())
    return image


def mirror(kind):
    """Surround the letters with the room. Its horizon runs behind the camera."""
    world = bpy.data.worlds.new("room")
    nodes, links = world.node_tree.nodes, world.node_tree.links
    picture = nodes.new("ShaderNodeTexEnvironment")
    picture.image = room(kind)
    direction = nodes.new("ShaderNodeTexCoord").outputs["Generated"]
    for turn in ((math.radians(90), 0, 0), (0, 0, math.radians(90))):
        mapping = nodes.new("ShaderNodeMapping")
        mapping.inputs["Rotation"].default_value = turn
        links.new(direction, mapping.inputs["Vector"])
        direction = mapping.outputs["Vector"]
    links.new(direction, picture.inputs["Vector"])
    background = next(node for node in nodes if node.type == "BACKGROUND")
    links.new(picture.outputs["Color"], background.inputs["Color"])
    return world


# ---- pictures ----


def studio(setup):
    """An empty scene with the camera straight in front of the title."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    if sys.platform == "darwin":
        cycles = bpy.context.preferences.addons["cycles"].preferences
        cycles.compute_device_type = "METAL"
        cycles.get_devices()
        for device in cycles.devices:
            device.use = device.type != "CPU"
        scene.cycles.device = "GPU"
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 10
    scene.cycles.transparent_max_bounces = 12
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    width, height = setup["size"]
    scene.render.resolution_x = setup["pixels"]
    scene.render.resolution_y = int(setup["pixels"] * height / width)
    camera = bpy.data.cameras.new("camera")
    camera.angle = math.radians(setup["lens"])
    camera.clip_end = 1000
    scene.camera = bpy.data.objects.new("camera", camera)
    scene.camera.location.z = width / 2 * UNIT / math.tan(camera.angle / 2)
    scene.collection.objects.link(scene.camera)
    return scene


def shoot(scene, path, samples):
    """Render to an array of rows from the top, with room for the bloom around it."""
    scene.cycles.samples = samples
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = "Non-Color"
    width, height = image.size
    pixels = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    pixels = pixels.reshape(height, width, 4)[::-1]
    return np.pad(pixels, ((MARGIN, MARGIN), (MARGIN, MARGIN), (0, 0)))


def blur(channel, sigma):
    """Three box blurs, which come close to a Gaussian."""
    radius = max(1, round((math.sqrt(4 * sigma * sigma + 1) - 1) / 2))
    size = 2 * radius + 1
    for axis in (0, 1) * 3:
        pad = [(0, 0), (0, 0)]
        pad[axis] = (radius + 1, radius)
        total = np.cumsum(np.pad(channel, pad), axis=axis, dtype=np.float64)
        ends = np.moveaxis(total, axis, 0)
        channel = np.moveaxis(ends[size:] - ends[:-size], 0, axis) / size
    return channel


def bloom(pixels, settings):
    """Let the brightest spots glow past the edge, tinted and faint on the letters."""
    threshold, exponent, tint, strengths = settings
    alpha = pixels[..., 3]
    color = pixels[..., :3] * alpha[..., None]
    hot = np.clip((color.max(-1) - threshold) / (1 - threshold), 0, 1) ** exponent
    source = hot[..., None] * (0.4 * color + 0.6 * np.array(tint))
    glow = sum(
        strength * np.stack([blur(source[..., i], sigma) for i in range(3)], -1)
        for sigma, strength in zip((7, 20), strengths)
    )
    color = 1 - (1 - color) * np.exp(-glow * (1 - 0.8 * alpha[..., None]))
    alpha = np.maximum(alpha, 1 - np.exp(-glow.max(-1)))
    alpha = np.maximum(alpha, color.max(-1))
    return np.dstack([color / np.maximum(alpha, 1e-4)[..., None], alpha])


def save(path, pixels):
    height, width, _ = pixels.shape
    image = bpy.data.images.new(path.stem, width, height, alpha=True)
    image.pixels.foreach_set(pixels[::-1].astype(np.float32).ravel())
    image.filepath_raw = str(path)
    image.file_format = "PNG"
    image.save()


def forge(name, folder):
    """Write <name>.png and <name>-rim.png, and return their box in the view."""
    finish, setup, letters = PIECES[name]
    finish = FINISHES[finish]
    shape = contours(letters, setup)
    scene = studio(setup)
    scene.world = mirror(finish["room"])
    root = bpy.data.objects.new("root", None)
    root.rotation_euler = (*map(math.radians, setup["tilt"]), 0)
    scene.collection.objects.link(root)
    ring = grow(shape, 6) + grow(shape, 0)
    parts = [
        place(mesh, material, setup, z, root)
        for mesh, material, z in (
            (solid(grow(shape, 26), 60, 6, 2), metal(*finish["base"]), -84),
            (solid(grow(shape, 16), 34, 6, 4), metal(*finish["band"]), -16),
            (solid(ring, 8, 9, 8), metal(*finish["lip"]), 22),
            (relief(shape), burning(finish, setup["flame"]), 22),
        )
    ]
    picture = bloom(shoot(scene, folder / "render.png", 96), finish["bloom"])
    # Only the band and the lip catch the glint that runs over the title.
    scene.world = None
    for part, lit in zip(parts, (0, 1, 1, 0)):
        part.data.materials[0] = flat(lit)
    mask = shoot(scene, folder / "render.png", 24)
    mask[..., 3] *= mask[..., 0]
    mask[..., :3] = 1
    rows, columns = np.nonzero(picture[..., 3] > 3 / 255)
    top, bottom = max(0, rows.min() - 2), rows.max() + 3
    left, right = max(0, columns.min() - 2), columns.max() + 3
    save(folder / f"{name}.png", picture[top:bottom, left:right])
    save(folder / f"{name}-rim.png", mask[top:bottom, left:right])
    edges = (left - MARGIN, top - MARGIN, right - left)
    return [int(edge) / setup["pixels"] for edge in edges]


if __name__ == "__main__":
    folder, *names = sys.argv[sys.argv.index("--") + 1 :]
    folder = Path(folder)
    boxes = {name: forge(name, folder) for name in names}
    (folder / "boxes.json").write_text(json.dumps(boxes))
