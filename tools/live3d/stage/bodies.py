"""Shared character rig for the three live loops."""


def bone(start, end, r, m, p):
    return parent(rod(start, end, r, m), p)


def joint(a, b, rad, matl, group):
    # bone length follows vector, retaining circumference
    v = Vector(b) - Vector(a)
    ob = bone((0, 0, 0), (0, 0, 1), rad, matl, group)
    ob.location = (Vector(a) + Vector(b)) * 0.5
    ob.scale.z = v.length
    ob.rotation_euler = v.to_track_quat("Z", "Y").to_euler()
    return ob


def bind(ob, a, b):
    v = Vector(b) - Vector(a)
    ob.location = (Vector(a) + Vector(b)) * 0.5
    ob.scale.z = v.length
    ob.rotation_euler = v.to_track_quat("Z", "Y").to_euler()


def _fabric(name, pixels):
    material = mat(name, (1, 1, 1), 0, 0.6)
    tree = material.node_tree
    texture = tree.nodes.new("ShaderNodeTexImage")
    texture.image = _paint_image(material.name, pixels)
    texture.extension = "EXTEND"
    tree.links.new(
        texture.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"]
    )
    return material


def _wrap(ob):
    # Front centre at u=0.5, back seam split per face. Height follows local Z
    # so the cuffs stay attached as the arm rig stretches and rotates.
    mesh = ob.data
    uv = mesh.uv_layers.active or mesh.uv_layers.new()
    low, high = min(v.co.z for v in mesh.vertices), max(v.co.z for v in mesh.vertices)
    for face in mesh.polygons:
        points = [mesh.vertices[i].co for i in face.vertices]
        angles = [0.5 + math.atan2(v.x, -v.y) / (2 * pi) for v in points]
        seam = max(angles) - min(angles) > 0.5
        for i, u, v in zip(face.loop_indices, angles, points):
            uv.data[i].uv = (u + (seam and u < 0.5), (v.z - low) / (high - low))
    return ob


def _outfit(body, drummer):
    base = (0.72, 0.073, 0.06) if drummer else (0.016, 0.114, 0.362)
    trim = (0.88, 1, 0.14) if drummer else (0.95, 0.96, 1)
    dark = (0.012, 0.014, 0.036)
    gold = (1, 0.51, 0.04)
    # Unrolled circumference and height in approximate stage units.
    y, x = np.mgrid[0:1.28:512j, -1.65:1.65:1024j]
    a = abs(x)
    pixels = np.ones((*x.shape, 4), dtype=np.float32)
    rgb = pixels[:, :, :3]
    rgb[:] = base
    opening = 0.265 - 0.15 * (y - 0.48) ** 2
    rgb[a < opening] = dark
    rgb[abs(a - opening) < 0.023] = trim
    # Chest emblem, neckline and pull tab.
    height = y - 0.65
    angle = (np.arctan2(x, height) + pi / 5) % (2 * pi / 5) - pi / 5
    radius = np.hypot(x, height) * (np.cos(angle) + 1.85 * np.sin(abs(angle)))
    rgb[radius < 0.224] = trim
    rgb[radius < 0.124] = base
    rgb[y > 1.03 + 0.29 * a] = dark
    rgb[abs(np.hypot(x, y - 1.02) - 0.053) < 0.014] = gold
    rgb[y < 0.185] = dark
    rgb[abs(y - 0.147) < 0.013] = trim
    rgb[(a < 0.107) & (abs(y - 0.147) < 0.058)] = gold
    if drummer:
        badge = np.hypot(a - 0.46, y - 0.92)
        rgb[badge < 0.145] = dark
        rgb[badge < 0.119] = trim
        rgb[badge < 0.096] = (0.12, 0.22, 0.34)
    else:
        rgb[(abs(a - 0.39) < 0.014) & (abs(y - 0.904) < 0.148)] = trim
        rgb[np.hypot(a - 0.39, y - 0.756) < 0.029] = gold
        strap = abs(x - (y - 0.69) * 0.86)
        rgb[(strap < 0.096) & (y > 0.12)] = (0.14, 0.19, 0.29)
        rgb[(strap < 0.078) & (y > 0.12)] = (0.004, 0.006, 0.016)

    torso = ball((0, 0, -0.66), (0.554, 0.37, 0.64), _fabric("Jacket", pixels), body)
    # Round shoulders and hem with a nearly straight waist.
    for vertex in torso.data.vertices:
        v = vertex.co
        factor = math.sqrt(1 + v.z**2 + v.z**4)
        v.x *= factor
        v.y *= factor
    _wrap(torso)

    def bands(name, stripes):
        strip = np.ones((256, 8, 4), dtype=np.float32)
        strip[:, :, :3] = base
        for start, end, color in stripes:
            strip[start:end, :, :3] = color
        return _fabric(name, strip)

    upper = bands("Sleeve", [(92, 132, dark if drummer else trim)])
    lower = bands("Sleeve", [(179, 200, trim), (207, 256, dark)])
    boot = bands("Boot", [(0, 116, dark), (116, 147, trim)])
    y, x = np.mgrid[0:1:128j, -1:1:256j]
    shoe = np.ones((*x.shape, 4), dtype=np.float32)
    shoe[:, :, :3] = base
    shoe[(y < 0.32) | (abs(x) < 0.185), :3] = (0.95, 0.96, 1)
    for h in (0.73, 0.84):
        shoe[(abs(x) < 0.27) & (abs(y - h) < 0.029), :3] = trim
    return upper, lower, boot, _fabric("Sneaker", shoe)


def buildArm(actor, a, sleeve, drummer, upper, lower):
    up = _wrap(joint((0, 0, 0), (1, 2, 3), 0.19, upper, actor))
    elbow = ball((0, 0, 0), 0.19, sleeve, actor)
    low = _wrap(joint((0, 0, 0), (1, 2, 3), 0.166, lower, actor))
    hand = ball((0, 0, 0), 0.164, skin, actor)
    stick = None
    if drummer:
        stick = group("Stick", (0, 0, 0), actor)
        parent(cylinder((0, 0, 0.252), 0.035, 1.027, umber, bev=0.012), stick)
        parent(cylinder((0, 0, 0.22), 0.036, 0.047, ink, bev=0.003), stick)
        parent(cylinder((0, 0, 0.771), 0.024, 0.13, umber, bev=0.006), stick)
        ball((0, 0, 0.86), (0.032, 0.032, 0.043), pearl, stick)

    def follow(shoulder, wrist, tip=None):
        u = Vector(shoulder)
        v = Vector(wrist)
        axis = (v - u).normalized()
        ref = Vector((a * 0.76, 0.75, -1))
        pole = (ref - axis * ref.dot(axis)).normalized()
        bend = math.sqrt(max(0.018, 0.571**2 - (v - u).length_squared / 4))
        e = u.lerp(v, 0.5) + pole * bend
        elbow.location = e
        bind(up, u, e)
        bind(low, e, e.lerp(v, 0.86))
        hand.location = v
        if stick:
            stick.location = v
            stick.rotation_euler = (Vector(tip) - v).to_track_quat("Z", "Y").to_euler()

    return follow


def knee_point(hip, ankle, thigh, shin, pole):
    """Two-bone leg: keep both segment lengths and bend the knee toward pole."""
    reach = ankle - hip
    span = min(reach.length, thigh + shin - 1e-5)
    axis = reach.normalized()
    along = (thigh * thigh - shin * shin + span * span) / (2 * span)
    lift = math.sqrt(max(0.0, thigh * thigh - along * along))
    side = (pole - axis * pole.dot(axis)).normalized()
    return hip + axis * along + side * lift


def musician(x, y, z, drummer):
    actor = group("Drums" if drummer else "Guitar", (x, y, 0))
    body = group("Shoulders", (0, 0, z), actor)
    legs = []
    head, tails, express = painted_head(body, drummer)
    uniform = bubble if drummer else coat
    upper, lower, boot, shoe = _outfit(body, drummer)
    parent(cylinder((0, 0, -0.088), 0.216, 0.34, skin), body)
    for a in [-1, 1]:
        ball((a * 0.447, 0, -0.34), 0.209, uniform, body)
        if drummer:
            hip = Vector((a * 0.251, 0, z - 1.28))
            knee = Vector((a * 0.48, -0.63, 0.97))
            ankle = Vector((a * 0.41, -0.776, 0.28))
        else:
            hip = Vector((a * 0.248, 0, z - 1.217))
            knee = Vector((a * 0.415, -0.125, 0.708))
            ankle = Vector((a * 0.566, 0.03 + a * 0.258, 0.247))
        pelvis = ball(hip, 0.24, ink, actor)
        thigh = joint(hip, knee, 0.203, ink, actor)
        bend = ball(knee, 0.197, ink, actor)
        shin = _wrap(joint(knee, ankle, 0.166, boot, actor))
        # The rest knee fixes each leg's segment lengths and bending plane.
        line = (ankle - hip).normalized()
        pole = (knee - hip) - line * (knee - hip).dot(line)
        legs.append(
            (pelvis, thigh, bend, shin, hip, ankle, pole.normalized(),
             (knee - hip).length, (ankle - knee).length)
        )
        foot = ball((ankle.x, ankle.y - 0.092, 0.188), (0.24, 0.412, 0.18), shoe, actor)
        foot.rotation_euler.z = a * 0.26
        _wrap(foot)
    if drummer:
        parent(cylinder((0, 0.049, 1.253), 0.57, 0.183, headMaterial), actor)
        parent(cylinder((0, 0, 0.591), 0.05, 1.18, steel), actor)
        for j in range(4):
            bone(
                (0, 0, 0.36),
                (cos(j * pi / 2) * 0.531, sin(j * pi / 2) * 0.531, 0.04),
                0.028,
                steel,
                actor,
            )
    controls = {a: buildArm(actor, a, uniform, drummer, upper, lower) for a in [-1, 1]}

    rest = body.matrix_basis.copy()
    restInverse = rest.inverted()

    def pose(pelvis, lean, roll, twist):
        """Tilt the torso about the hips and carry the hips by pelvis.

        Both legs keep their ankles and segment lengths. If the pelvis would
        overstretch a leg, it sinks just enough, so no limb ever lengthens.
        """
        pelvis = Vector(pelvis)
        for _, _, _, _, hip, ankle, _, thigh, shin in legs:
            reach = hip + pelvis - ankle
            limit = (thigh + shin) * 0.997
            if reach.length > limit:
                flat = reach.x * reach.x + reach.y * reach.y
                pelvis.z -= reach.z - math.sqrt(max(0.0, limit * limit - flat))
        pivot = Vector((0, 0, legs[0][4].z)) + pelvis
        turn = Euler((lean, roll, twist)).to_matrix()
        body.location = pivot + turn @ (Vector((0, 0, z)) - pivot + pelvis)
        body.rotation_euler = turn.to_euler()
        for ball_, thigh, bend, shin, hip, ankle, pole, upper, lower in legs:
            h = hip + pelvis
            k = knee_point(h, ankle, upper, lower, pole)
            ball_.location = h
            bind(thigh, h, k)
            bend.location = k
            bind(shin, k, ankle)

    def carry(point):
        """Map an actor-space point at the rest pose onto the current torso."""
        return body.matrix_basis @ restInverse @ Vector(point)

    def frame(matrix):
        """Map an actor-space transform at the rest pose onto the current torso."""
        return body.matrix_basis @ restInverse @ matrix

    def dance(beat, turn, nod, smile):
        head.rotation_euler = (
            nod,
            0.079 * sin(beat * pi * 0.5 + 0.5),
            turn,
        )
        for i, tail in enumerate(tails):
            tail.rotation_euler = (
                0.106 * sin(beat * pi * 0.5),
                (0.07 + i * 0.029) * cos(beat * pi * 0.5)
                - 0.12 * math.cos(beat * pi * 2 - 0.71),
                0.12 * sin(beat * pi * 0.5),
            )
        express(beat, smile)

    def sway(dx, dz, roll):
        """Bob and sway the torso about its own origin with the hips at rest."""
        pose((0, 0, 0), 0, 0, 0)
        body.location = Vector((dx, 0, z + dz))
        body.rotation_euler = (0, roll, 0)

    controls["pose"], controls["carry"], controls["frame"] = pose, carry, frame
    controls["sway"] = sway
    return actor, dance, controls


headMaterial = head
