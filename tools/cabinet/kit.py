"""Materials, solid parts and the studio of the cabinet. Blender runs this file.

Lenses shine white. Each belongs to a light group, which is rendered apart from
the studio, so that the game can give it a colour and move the light."""

import math

import bmesh
import bpy
from mathutils import Vector
import numpy as np

from shapes import CAMERA, H, W


def linear(color):
    """'#rrggbb' as the linear values that Blender expects."""
    values = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(
        v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in values
    )


def pattern(kind, n=256):
    """Height of one tile, and where a perforated sheet has metal."""
    v, u = np.mgrid[0:n, 0:n] / n
    if kind == "prism":
        height = 1 - np.maximum(abs(u - 0.5), abs(v - 0.5)) * 2
        return height, np.ones_like(height)
    d = np.minimum(
        np.hypot((u + 0.5) % 1 - 0.5, (v + 0.5) % 1 - 0.5), np.hypot(u - 0.5, v - 0.5)
    )
    return np.clip((d - 0.22) * 14, 0, 1), np.clip((d - 0.235) * 40, 0, 1)


class Kit:
    def __init__(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = bpy.context.scene
        self.groups = []
        self.materials = {}
        self.tiles = {}

    # ---- materials ----

    def _tile(self, tree, kind, which, pitch):
        key = kind + which
        if key not in self.tiles:
            values = pattern(kind)[0 if which == "height" else 1]
            image = bpy.data.images.new(
                key, values.shape[1], values.shape[0], float_buffer=True, is_data=True
            )
            pixels = np.ones((*values.shape, 4), np.float32)
            pixels[..., :3] = values[..., None]
            image.pixels.foreach_set(pixels.ravel())
            image.pack()
            self.tiles[key] = image
        place = tree.nodes.new("ShaderNodeNewGeometry")
        scale = tree.nodes.new("ShaderNodeMapping")
        scale.vector_type = "TEXTURE"
        scale.inputs["Scale"].default_value = (pitch, pitch, 1)
        texture = tree.nodes.new("ShaderNodeTexImage")
        texture.image, texture.extension = self.tiles[key], "REPEAT"
        tree.links.new(place.outputs["Position"], scale.inputs[0])
        tree.links.new(scale.outputs[0], texture.inputs[0])
        return texture.outputs[0]

    @staticmethod
    def _bump(tree, height, distance, strength=1.0):
        bump = tree.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = strength
        bump.inputs["Distance"].default_value = distance
        tree.links.new(height, bump.inputs["Height"])
        shader = tree.nodes["Principled BSDF"]
        tree.links.new(bump.outputs[0], shader.inputs["Normal"])

    def _shader(self, color, metal, rough, coat, coat_rough=0.04):
        material = bpy.data.materials.new("part")
        material.use_nodes = True
        inputs = material.node_tree.nodes["Principled BSDF"].inputs
        inputs["Base Color"].default_value = (*linear(color), 1)
        inputs["Metallic"].default_value = metal
        inputs["Roughness"].default_value = rough
        inputs["Coat Weight"].default_value = coat
        inputs["Coat Roughness"].default_value = coat_rough
        return material, material.node_tree, inputs

    def solid(self, color, metal=0.0, rough=0.4, coat=0.0, coat_rough=0.04, grain=0.0):
        """Paint, plastic or metal. The grain is the depth of a leather texture."""
        key = ("solid", color, metal, rough, coat, coat_rough, grain)
        if key not in self.materials:
            material, tree, _ = self._shader(color, metal, rough, coat, coat_rough)
            if grain:
                noise = tree.nodes.new("ShaderNodeTexVoronoi")
                noise.inputs["Scale"].default_value = 9
                place = tree.nodes.new("ShaderNodeNewGeometry")
                tree.links.new(place.outputs["Position"], noise.inputs[0])
                self._bump(tree, noise.outputs[0], 0.25 / 9, grain)
            self.materials[key] = material
        return self.materials[key]

    def gloss(self, color):
        return self.solid(color, rough=0.22, coat=1.0, coat_rough=0.03)

    def net(self, color, rough, pitch, depth):
        """Perforated metal. The holes are black."""
        material, tree, inputs = self._shader(color, 1.0, rough, 0.0)
        self._bump(tree, self._tile(tree, "dots", "height", pitch), depth * pitch)
        metal = self._tile(tree, "dots", "metal", pitch)
        mix = tree.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.inputs[6].default_value = (*linear("#020203"), 1)
        mix.inputs[7].default_value = (*linear(color), 1)
        tree.links.new(metal, mix.inputs[0])
        tree.links.new(mix.outputs[2], inputs["Base Color"])
        tree.links.new(metal, inputs["Metallic"])
        smooth = tree.nodes.new("ShaderNodeMapRange")
        smooth.inputs[3].default_value, smooth.inputs[4].default_value = 0.9, rough
        tree.links.new(metal, smooth.inputs[0])
        tree.links.new(smooth.outputs[0], inputs["Roughness"])
        return material

    def lens(self, group, color, metal, rough, power, core=0.0):
        """A plate lit from behind. A core makes the middle brighter than the rim."""
        self._join(group)
        key = ("lens", color, metal, rough, power, core)
        if key not in self.materials:
            material, tree, inputs = self._shader(color, metal, rough, 1.0)
            inputs["Emission Color"].default_value = (1, 1, 1, 1)
            inputs["Emission Strength"].default_value = power
            if core:
                facing = tree.nodes.new("ShaderNodeLayerWeight")
                turn, shape, scale = (
                    tree.nodes.new("ShaderNodeMath") for _ in range(3)
                )
                turn.operation, shape.operation = "SUBTRACT", "POWER"
                scale.operation = "MULTIPLY"
                turn.inputs[0].default_value = 1
                shape.inputs[1].default_value, scale.inputs[1].default_value = (
                    core,
                    power,
                )
                tree.links.new(facing.outputs["Facing"], turn.inputs[1])
                tree.links.new(turn.outputs[0], shape.inputs[0])
                tree.links.new(shape.outputs[0], scale.inputs[0])
                tree.links.new(scale.outputs[0], inputs["Emission Strength"])
            self.materials[key] = material
        return self.materials[key]

    def reflector(self, group, power, pitch):
        """Prisms behind the feathers. They spread a little of the light."""
        self._join(group)
        material, tree, inputs = self._shader("#3a4452", 1.0, 0.1, 1.0)
        inputs["Emission Color"].default_value = (1, 1, 1, 1)
        height = self._tile(tree, "prism", "height", pitch)
        self._bump(tree, height, pitch)
        light, scale = (tree.nodes.new("ShaderNodeMath") for _ in range(2))
        light.operation, scale.operation = "MULTIPLY_ADD", "MULTIPLY"
        light.inputs[1].default_value, light.inputs[2].default_value = 0.75, 0.42
        scale.inputs[1].default_value = power
        tree.links.new(height, light.inputs[0])
        tree.links.new(light.outputs[0], scale.inputs[0])
        tree.links.new(scale.outputs[0], inputs["Emission Strength"])
        return material

    def resin(self, group, color, power, core, clear, rough=0.08, soft=False):
        """Clear resin whose surface says how bright it is at each point."""
        key = ("resin", group, color, power, clear, rough)
        if key in self.materials:
            return self.materials[key]
        material = self.lens(group, color, 0.0, rough, power, core).copy()
        tree = material.node_tree
        inputs = tree.nodes["Principled BSDF"].inputs
        inputs["Transmission Weight"].default_value = clear
        inputs["IOR"].default_value = 1.4
        if soft:
            inputs["IOR"].default_value = 1.16
            inputs["Specular IOR Level"].default_value = 0.35
            inputs["Coat Weight"].default_value = 0.25
        strength = inputs["Emission Strength"]
        source = strength.links[0].from_socket
        glow, scale = (
            tree.nodes.new("ShaderNodeAttribute"),
            tree.nodes.new("ShaderNodeMath"),
        )
        glow.attribute_name, scale.operation = "glow", "MULTIPLY"
        tree.links.new(glow.outputs["Fac"], scale.inputs[0])
        tree.links.new(source, scale.inputs[1])
        tree.links.new(scale.outputs[0], strength)
        self.materials[key] = material
        return material

    # ---- parts ----

    def _join(self, group):
        if group not in self.groups:
            self.groups.append(group)

    def add(self, mesh, material, group=None, smooth=35):
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        mesh.set_sharp_from_angle(angle=math.radians(smooth))
        mesh.materials.clear()
        mesh.materials.append(material)
        part = bpy.data.objects.new("part", mesh)
        self.scene.collection.objects.link(part)
        if group:
            self._join(group)
            part.lightgroup = group
        return part

    def _curve(
        self,
        outlines,
        z,
        depth=0.0,
        bevel=0.0,
        steps=0,
        offset=0.0,
        flat=True,
        closed=True,
    ):
        curve = bpy.data.curves.new("curve", "CURVE")
        curve.dimensions = "2D" if flat else "3D"
        if flat:
            curve.fill_mode = "BOTH"
        curve.extrude, curve.offset = depth, offset
        curve.bevel_depth, curve.bevel_resolution = bevel, steps
        for outline in outlines:
            points = [outline[0]]
            points += [
                p for q, p in zip(outline, outline[1:]) if math.dist(p, q) > 1e-4
            ]
            spline = curve.splines.new("POLY")
            spline.points.add(len(points) - 1)
            spline.use_cyclic_u = closed
            for target, p in zip(spline.points, points):
                target.co = (p[0] - W / 2, H / 2 - p[1], p[2] if len(p) > 2 else 0, 1)
        part = bpy.data.objects.new("curve", curve)
        self.scene.collection.objects.link(part)
        part.location.z = z
        graph = bpy.context.evaluated_depsgraph_get()
        mesh = bpy.data.meshes.new_from_object(part.evaluated_get(graph))
        mesh.transform(part.matrix_basis)
        bpy.data.objects.remove(part)
        return mesh

    def extrude(self, shape, z, depth, material, bevel=0.35, steps=3, group=None):
        """Raise an outline by depth. A list of outlines cuts the inner ones out."""
        outlines = list(shape) if isinstance(shape[0][0], (tuple, list)) else [shape]
        bevel = min(bevel, depth / 2 - 1e-3)
        body = max(0.0, depth / 2 - bevel)
        mesh = self._curve(outlines, z + depth / 2, body, bevel, steps, -bevel)
        return self.add(mesh, material, group)

    def plate(self, outline, z, material, group=None):
        return self.add(self._curve([outline], z), material, group)

    def tube(self, points, radius, z, material, closed=False):
        mesh = self._curve([points], z, 0, radius, 6, 0, False, closed)
        self.add(mesh, material, smooth=60)
        if not closed:
            for p in (points[0], points[-1]):
                self.ball(p[0], p[1], radius, material, z + (p[2] if len(p) > 2 else 0))

    def lathe(self, outline, cx, cy, material, z=0.0, group=None, smooth=35, steps=72):
        """Turn a list of (radius, height) around the axis that faces the player."""
        turns = [2 * math.pi * k / steps for k in range(steps)]
        points = [
            (cx - W / 2 + r * math.cos(a), H / 2 - cy + r * math.sin(a), z + height)
            for r, height in outline
            for a in turns
        ]
        faces = []
        for j in range(len(outline) - 1):
            for k in range(steps):
                a, b = j * steps + k, j * steps + (k + 1) % steps
                faces.append((a, b, b + steps, a + steps))
        mesh = bpy.data.meshes.new("lathe")
        mesh.from_pydata(points, [], faces)
        mesh.validate()
        work = bmesh.new()
        work.from_mesh(mesh)
        bmesh.ops.remove_doubles(work, verts=work.verts, dist=1e-4)
        bmesh.ops.recalc_face_normals(work, faces=work.faces)
        if sum(f.normal.z * f.calc_area() for f in work.faces) < 0:
            bmesh.ops.reverse_faces(work, faces=work.faces)
        work.to_mesh(mesh)
        work.free()
        return self.add(mesh, material, group, smooth)

    def ball(self, cx, cy, r, material, z):
        angles = np.linspace(0, math.pi, 41)
        outline = [(r * math.sin(a), r * math.cos(a)) for a in angles]
        return self.lathe(outline, cx, cy, material, z, smooth=60, steps=64)

    def beads(self, spots, material, z, group):
        """Small half balls at (x, y, radius)."""
        steps, rows = 14, 5
        points, faces = [], []
        for cx, cy, r in spots:
            first = len(points)
            for j in range(rows):
                a = math.pi / 2 * j / rows
                for k in range(steps):
                    b = 2 * math.pi * k / steps
                    x, y = cx - W / 2, H / 2 - cy
                    ring = r * math.cos(a)
                    points.append(
                        (
                            x + ring * math.cos(b),
                            y + ring * math.sin(b),
                            z + r * 0.8 * math.sin(a),
                        )
                    )
            points.append((cx - W / 2, H / 2 - cy, z + r * 0.8))
            for j in range(rows):
                for k in range(steps):
                    p, q = first + j * steps + k, first + j * steps + (k + 1) % steps
                    top = (p, q, first + rows * steps)
                    faces.append(top if j == rows - 1 else (p, q, q + steps, p + steps))
        mesh = bpy.data.meshes.new("beads")
        mesh.from_pydata(points, [], faces)
        return self.add(mesh, material, group, 80)

    def sheet(self, rows, material, group=None, smooth=40, glow=None):
        """A surface through rows of (x, y, z). glow holds the light at each point."""
        n, m = len(rows), len(rows[0])
        points = np.array(
            [(p[0] - W / 2, H / 2 - p[1], p[2]) for row in rows for p in row]
        )
        faces = [
            (j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i)
            for j in range(n - 1)
            for i in range(m - 1)
        ]
        a, b, c, d = (points[[f[k] for f in faces]] for k in range(4))
        u, v = c - a, d - b
        if np.sum(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]) < 0:
            faces = [f[::-1] for f in faces]
        mesh = bpy.data.meshes.new("sheet")
        mesh.from_pydata(points.tolist(), [], faces)
        if glow is not None:
            mesh.attributes.new("glow", "FLOAT", "POINT")
            mesh.attributes["glow"].data.foreach_set(
                "value", np.array(glow, np.float32).ravel()
            )
        return self.add(mesh, material, group, smooth)

    def slope(self, outer, z0, inner, z1, material):
        """The bevel between two outlines with the same number of points."""
        rows = [
            [(*p[:2], z) for p in [*edge, edge[0]]]
            for edge, z in ((outer, z0), (inner, z1))
        ]
        return self.sheet(rows, material, smooth=30)

    def feather(
        self,
        spine,
        width,
        high,
        material,
        group=None,
        ribs=0,
        rib=0.12,
        ridge=1.0,
        across=13,
        glow=None,
    ):
        """One feather along a line of (x, y, z). width(t) is half its width.

        The height follows the width. A ridge of 1 is a roof and 2 is round."""
        across = max(across, ribs * 6 + 1) if ribs else across
        s, normal = np.array(spine, float), None
        d = np.gradient(s[:, :2], axis=0)
        d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
        normal = np.stack([-d[:, 1], d[:, 0]], -1)
        rows, light = [], []
        for k, (x, y, z) in enumerate(s):
            t = k / (len(s) - 1)
            w = max(width(t), 0.02)
            row, shine = [], []
            for q in np.linspace(-1, 1, across):
                height = z + high * w * (1 - abs(q) ** ridge)
                if ribs:
                    height += (
                        rib
                        * abs(math.sin(math.pi * ribs * (q + 1) / 2))
                        * min(1, w / 1.2)
                    )
                row.append((x + normal[k, 0] * q * w, y + normal[k, 1] * q * w, height))
                shine.append(glow(t, q) if glow else 1.0)
            low = [(p[0], p[1], p[2] - 1.2) for p in (row[0], row[-1])]
            rows.append([low[0], *row, low[1]])
            light.append([shine[0], *shine, shine[-1]])
        return self.sheet(rows, material, group, 50, light)

    def ribbed(self, ring, outline, material, group, pitch, rib):
        """Resin around a frame, with one ridge per pitch along the way round.

        ring(d) is the outline moved inwards by d. outline lists (d, z, glow)."""
        base = ring(outline[0][0])
        n = len(base)
        sides = [math.dist(base[i], base[(i + 1) % n]) for i in range(n)]
        cuts = [max(1, int(side / 0.3)) for side in sides]
        way = [
            sum(sides[:i]) + sides[i] * k / cuts[i]
            for i in range(n)
            for k in range(cuts[i])
        ]
        count = max(4, round(sum(sides) / pitch))
        ridges = [abs(math.sin(math.pi * v / sum(sides) * count)) for v in way]
        rows, light = [], []
        for j, (d, z, shine) in enumerate(outline):
            p = ring(d)
            edge = [
                tuple(
                    (1 - k / cuts[i]) * p[i][a] + k / cuts[i] * p[(i + 1) % n][a]
                    for a in (0, 1)
                )
                for i in range(n)
                for k in range(cuts[i])
            ]
            cut = 0 if j in (0, len(outline) - 1) else rib
            row = [(x, y, z - cut * (1 - q)) for (x, y), q in zip(edge, ridges)]
            values = [shine * (0.22 + q**3) for q in ridges]
            rows.append([*row, row[0]])
            light.append([*values, values[0]])
        return self.sheet(rows, material, group, 50, light)

    def picture(self, outline, path, z, focus, zoom, group):
        """A printed film lit from behind. The picture covers the outline."""
        image = bpy.data.images.load(str(path), check_existing=True)
        xs, ys = zip(*outline)
        x, y, w, h = min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)
        scale = max(w / image.size[0], h / image.size[1]) * zoom
        shown = w / (image.size[0] * scale), h / (image.size[1] * scale)
        left, top = (min(max(f - s / 2, 0), 1 - s) for f, s in zip(focus, shown))
        mesh = self._curve([outline], z)
        layer = (
            mesh.uv_layers.new(name="film") if not mesh.uv_layers else mesh.uv_layers[0]
        )
        for loop in mesh.loops:
            co = mesh.vertices[loop.vertex_index].co
            u, v = (co.x + W / 2 - x) / w, (H / 2 - co.y - y) / h
            layer.data[loop.index].uv = (left + u * shown[0], 1 - (top + v * shown[1]))
        material, tree, inputs = self._shader("#ffffff", 0.0, 0.35, 0.5, 0.03)
        texture = tree.nodes.new("ShaderNodeTexImage")
        texture.image, texture.extension = image, "EXTEND"
        tree.links.new(texture.outputs[0], inputs["Base Color"])
        inputs["Emission Color"].default_value = (1, 1, 1, 1)
        inputs["Emission Strength"].default_value = 1.0
        return self.add(mesh, material, group)

    # ---- studio ----

    def light(self, key=1.0, side=1.15, low=0.6):
        """A dark floor, a bright horizon and cards that the metal reflects."""
        world = bpy.data.worlds.new("studio")
        self.scene.world = world
        world.use_nodes = True
        tree = world.node_tree
        tree.nodes.clear()
        kinds = (
            "OutputWorld",
            "Background",
            "TexCoord",
            "SeparateXYZ",
            "MapRange",
            "ValToRGB",
        )
        out, back, place, split, scale, ramp = (
            tree.nodes.new("ShaderNode" + k) for k in kinds
        )
        scale.inputs[1].default_value, scale.inputs[2].default_value = -1, 1
        back.inputs[1].default_value = 1.15
        for a, b in (
            (place.outputs["Generated"], split.inputs[0]),
            (split.outputs["Y"], scale.inputs[0]),
            (scale.outputs[0], ramp.inputs[0]),
            (ramp.outputs[0], back.inputs[0]),
            (back.outputs[0], out.inputs[0]),
        ):
            tree.links.new(a, b)
        stops = ramp.color_ramp.elements
        stops[0].position, stops[0].color = 0.0, (*linear("#0a0c12"), 1)
        stops[1].position, stops[1].color = 1.0, (0.16, 0.16, 0.16, 1)
        for at, value in (
            (0.3, 0.05),
            (0.415, 0.16),
            (0.47, 0.46),
            (0.515, 0.8),
            (0.555, 0.52),
            (0.64, 0.24),
            (0.78, 0.12),
        ):
            stops.new(at).color = (value, value, value, 1)
        world.lightgroup = "studio"
        for place, size, power, tint in (
            ((30, 330, 330), (420, 170), 6.4 * key, (1, 1, 1)),
            ((-60, 170, 420), (170, 30), 4.0 * key, (1, 1, 1)),
            ((0, 60, 900), (900, 260), 0.3 * key, (1, 1, 1)),
            ((-300, 40, 190), (70, 330), 3.6 * side, (0.86, 0.94, 1.0)),
            ((300, 0, 170), (70, 330), 3.0 * side, (1.0, 0.95, 0.88)),
            ((0, -330, 230), (260, 60), 2.4 * low, (1, 1, 1)),
        ):
            self._card(place, size, power, tint)

    def _card(self, place, size, power, tint):
        material = bpy.data.materials.new("card")
        material.use_nodes = True
        tree = material.node_tree
        tree.nodes.clear()
        out, glow = (
            tree.nodes.new("ShaderNodeOutputMaterial"),
            tree.nodes.new("ShaderNodeEmission"),
        )
        glow.inputs[0].default_value, glow.inputs[1].default_value = (*tint, 1), power
        tree.links.new(glow.outputs[0], out.inputs[0])
        a, b = size[0] / 2, size[1] / 2
        mesh = bpy.data.meshes.new("card")
        mesh.from_pydata(
            [(-a, -b, 0), (a, -b, 0), (a, b, 0), (-a, b, 0)], [], [(0, 1, 2, 3)]
        )
        mesh.materials.append(material)
        card = bpy.data.objects.new("card", mesh)
        self.scene.collection.objects.link(card)
        card.location = place
        card.rotation_euler = (-Vector(place)).to_track_quat("Z", "Y").to_euler()
        card.visible_camera = False
        card.lightgroup = "studio"

    def camera(self):
        data = bpy.data.cameras.new("camera")
        camera = bpy.data.objects.new("camera", data)
        self.scene.collection.objects.link(camera)
        camera.location = (0, 0, CAMERA)
        data.sensor_fit, data.clip_end = "VERTICAL", 5000
        data.angle_y = 2 * math.atan(H / 2 / CAMERA)
        self.scene.camera = camera
