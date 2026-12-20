"""Shared character rig for the three live loops."""

from mathutils import Matrix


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


TEE = (0.86, 0.86, 0.84)
SHORTS = (0.016, 0.016, 0.02)
STRIPE = (0.95, 0.95, 0.95)


def torso_y(x, z, back=False):
    """Depth of the torso surface at body-space x and z, in front or behind."""
    vz = min(0.999, max(-0.999, (z + 0.66) / 0.64))
    f = math.sqrt(1 + vz**2 + vz**4)
    vx = x / (0.554 * f)
    vy = math.sqrt(max(0.0, 1 - vz * vz - vx * vx))
    return (1 if back else -1) * 0.37 * f * vy


def aim(ob, origin, z, x, length=None):
    """Point local Z along z and local X toward x, so a painted stripe at
    u = 0.75 (local +X) always faces the given side."""
    z = Vector(z).normalized()
    x = Vector(x)
    x = (x - z * x.dot(z)).normalized()
    y = z.cross(x)
    ob.location = origin
    ob.rotation_euler = Matrix((x, y, z)).transposed().to_euler("XYZ", ob.rotation_euler)
    if length is not None:
        ob.scale.z = length


def span(ob, a, b, side):
    """Stretch a unit joint from a to b with its local +X toward side."""
    a, b = Vector(a), Vector(b)
    aim(ob, (a + b) * 0.5, b - a, side, (b - a).length)


def _outfit(body, drummer):
    base = (0.6, 0.045, 0.038) if drummer else (0.02, 0.075, 0.38)
    rib = tuple(c * 0.7 for c in base)
    zipper = (0.42, 0.43, 0.47)
    # Unrolled circumference and height in approximate stage units.
    y, x = np.mgrid[0:1.28:512j, -1.65:1.65:1024j]
    a = abs(x)
    pixels = np.ones((*x.shape, 4), dtype=np.float32)
    rgb = pixels[:, :, :3]
    rgb[:] = base
    # The jacket hangs open over a plain white crew-neck T-shirt.
    opening = 0.17 + 0.07 * np.clip((y - 0.2) / 0.85, 0, 1)
    tee = a < opening
    rgb[tee] = TEE
    rgb[tee & (abs(y - (1.1 + 0.4 * a * a)) < 0.011)] = (0.7, 0.7, 0.7)
    rgb[(abs(a - opening) < 0.013) & (y > 0.17)] = zipper
    # Ribbed jacket hem over black shorts.
    rgb[~tee & (y > 0.17) & (y < 0.27)] = rib
    rgb[y < 0.17] = SHORTS
    if drummer:
        rgb[(abs(a - 0.825) < 0.013) & (y < 0.17)] = STRIPE
    torso = ball((0, 0, -0.66), (0.554, 0.37, 0.64), _fabric("Jacket", pixels), body)
    # Round shoulders and hem with a nearly straight waist.
    for vertex in torso.data.vertices:
        v = vertex.co
        factor = math.sqrt(1 + v.z**2 + v.z**4)
        v.x *= factor
        v.y *= factor
    _wrap(torso)

    def sleeve(name, cuff):
        # Two white lines down the outer side (u = 0.75), a ribbed cuff at the wrist.
        u = np.linspace(0, 1, 256)
        strip = np.ones((64, 256, 4), dtype=np.float32)
        strip[:, :, :3] = base
        lines = (abs(u - 0.725) < 0.013) | (abs(u - 0.775) < 0.013)
        strip[:, lines, :3] = STRIPE
        if cuff:
            strip[54:, :, :3] = rib
        return _fabric(name, strip)

    def shorts(name):
        u = np.linspace(0, 1, 128)
        strip = np.ones((64, 128, 4), dtype=np.float32)
        strip[:, :, :3] = SHORTS
        if drummer:
            # A thin white line down the outer side and piping at the hem.
            strip[:, abs(u - 0.75) < 0.016, :3] = STRIPE
            strip[58:61, :, :3] = STRIPE
        return _fabric(name, strip)

    y, x = np.mgrid[0:1:128j, -1:1:256j]
    shoe = np.ones((*x.shape, 4), dtype=np.float32)
    if drummer:
        upper, sole, lace = base, (0.95, 0.96, 1), (0.95, 0.96, 1)
    else:
        upper, sole, lace = (0.02, 0.02, 0.024), (0.07, 0.07, 0.08), (0.2, 0.2, 0.22)
    shoe[:, :, :3] = upper
    shoe[(y < 0.32) | (abs(x) < 0.185), :3] = sole
    for h in (0.73, 0.84):
        shoe[(abs(x) < 0.27) & (abs(y - h) < 0.029), :3] = lace
    return (
        sleeve("Sleeve", False),
        sleeve("Sleeve", True),
        mat("Shorts", SHORTS, 0, 0.6),
        shorts("Shorts leg"),
        _fabric("Sneaker", shoe),
    )


SLEEVE_FRONT = 0.7


def buildArm(actor, a, drummer, upper, lower):
    top = _wrap(ball((0, 0, 0), 0.209, upper, actor))
    up = _wrap(joint((0, 0, 0), (1, 2, 3), 0.19, upper, actor))
    elbow = _wrap(ball((0, 0, 0), 0.19, upper, actor))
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
        # The sleeve lines run along the normal of the arm's bending plane,
        # mirrored per arm and turned a little toward the audience. Every
        # piece shares it, so the lines stay on the outer front of the arm
        # and carry on over the shoulder and the elbow.
        side = axis.cross(pole) * a + Vector((0, -SLEEVE_FRONT, 0))
        upper_dir = (e - u).normalized()
        lower_dir = (v - e).normalized()
        aim(top, u, upper_dir, side)
        span(up, u, e, side)
        aim(elbow, e, upper_dir + lower_dir, side)
        span(low, e, e.lerp(v, 0.86), side)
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


def _headphones(body):
    """Black headphones around the neck, riding on the torso below the chin.

    Her right cup rests on the collarbone in front. Her left hand winds up
    past her left collarbone for the snare and hi-hat, so the left cup lies
    on top of the shoulder beside the neck, clear of the hand, the stick and
    the nodding head on every frame. The band runs behind the neck.
    """
    shell_ = mat("Headphones", (0.01, 0.01, 0.013), 0.25, 0.3)
    pad = mat("Ear pad", (0.035, 0.035, 0.042), 0, 0.75)
    for center, facing in (((-0.36, -0.28, -0.2), (-1, -0.6, 0.3)), ((0.365, 0.08, -0.14), (0.8, 0.1, 0.6))):
        cup = group("Ear cup", center, body)
        cup.rotation_euler = Vector(facing).to_track_quat("Z", "Y").to_euler()
        parent(cylinder((0, 0, 0.018), 0.1, 0.064, shell_, bev=0.026), cup)
        parent(cylinder((0, 0, -0.034), 0.095, 0.042, pad, bev=0.018), cup)
        parent(cylinder((0, 0, 0.056), 0.056, 0.018, shell_, bev=0.007), cup)
    path(
        [
            (-0.4, -0.2, -0.13),
            (-0.38, 0.06, -0.05),
            (0.0, 0.31, -0.03),
            (0.3, 0.2, -0.07),
            (0.36, 0.12, -0.11),
        ],
        0.03,
        shell_,
        body,
    )


def _collar(body, drummer):
    """Mel's stand collar, or Nagi's folded hood and white drawstrings."""
    if drummer:
        color = (0.6, 0.045, 0.038)
        path(
            [(0.2, -0.22, -0.03), (0.29, 0.0, -0.02), (0.0, 0.29, -0.02), (-0.29, 0.0, -0.02), (-0.2, -0.22, -0.03)],
            0.05,
            mat("Collar", color, 0, 0.6),
            body,
        )
        return
    hood = mat("Hood", (0.02, 0.075, 0.38), 0, 0.6)
    lining = mat("Hood lining", (0.012, 0.04, 0.2), 0, 0.7)
    # The hood's rim lies around the neck; the hood itself folds down the back.
    path(
        [(0.22, -0.25, -0.07), (0.33, 0.0, -0.03), (0.0, 0.34, -0.03), (-0.33, 0.0, -0.03), (-0.22, -0.25, -0.07)],
        0.06,
        hood,
        body,
    )
    fold = ball((0, 0.36, -0.3), (0.36, 0.13, 0.27), hood, body)
    fold.rotation_euler.x = -0.25
    inner = ball((0, 0.43, -0.16), (0.24, 0.05, 0.12), lining, body)
    inner.rotation_euler.x = -0.4
    cord = mat("Drawstring", (0.9, 0.9, 0.88), 0, 0.5)
    for a in [-1, 1]:
        x = a * 0.26
        top, low = -0.12, -0.5
        points = [(x, torso_y(x, z) - 0.03, z) for z in (top, (top + low) / 2, low)]
        path(points, 0.016, cord, body)
        parent(cylinder((x, torso_y(x, low) - 0.03, low - 0.03), 0.022, 0.06, cord), body)


SHORTS_REACH = 0.48
SOCK_HEIGHT = 0.2


def place_leg(leg, hip, knee):
    """Carry the shorts hem, the bare thigh and the shin between hip, knee and
    the planted ankle. The hem keeps its share of the thigh and its side line
    stays on the outside of the leg."""
    ankle = leg["ankle"]
    outward = Vector((leg["side"], 0, 0))
    leg["seat"].location = hip
    span(leg["trunk"], hip, hip.lerp(knee, SHORTS_REACH), outward)
    span(leg["skin"], hip, knee, outward)
    leg["knee"].location = knee
    span(leg["calf"], knee, ankle, outward)
    if leg["sock"]:
        span(leg["sock"], ankle, ankle + (knee - ankle).normalized() * SOCK_HEIGHT, outward)


def musician(x, y, z, drummer):
    actor = group("Drums" if drummer else "Guitar", (x, y, 0))
    body = group("Shoulders", (0, 0, z), actor)
    legs = []
    head, tails, express = painted_head(body, drummer)
    upper, lower, seat, trunks, shoe = _outfit(body, drummer)
    parent(cylinder((0, 0, -0.088), 0.216, 0.34, skin), body)
    sock = mat("Sock", (0.025, 0.025, 0.03), 0, 0.7)
    for a in [-1, 1]:
        if drummer:
            hip = Vector((a * 0.251, 0, z - 1.28))
            knee = Vector((a * 0.48, -0.63, 0.97))
            ankle = Vector((a * 0.41, -0.776, 0.28))
        else:
            hip = Vector((a * 0.248, 0, z - 1.217))
            knee = Vector((a * 0.415, -0.125, 0.708))
            ankle = Vector((a * 0.566, 0.03 + a * 0.258, 0.247))
        # The rest knee fixes each leg's segment lengths and bending plane.
        line = (ankle - hip).normalized()
        pole = (knee - hip) - line * (knee - hip).dot(line)
        leg = {
            "side": a,
            "hip": hip,
            "ankle": ankle,
            "pole": pole.normalized(),
            "thigh": (knee - hip).length,
            "shin": (ankle - knee).length,
            # Shorts from the waist to the upper thigh, bare legs below.
            "seat": ball(hip, 0.24, seat, actor),
            "trunk": _wrap(joint(hip, knee, 0.236, trunks, actor)),
            "skin": joint(hip, knee, 0.185, skin, actor),
            "knee": ball(knee, 0.178, skin, actor),
            "calf": joint(knee, ankle, 0.158, skin, actor),
            "sock": None if drummer else joint(knee, ankle, 0.17, sock, actor),
        }
        place_leg(leg, hip, knee)
        legs.append(leg)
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
    if drummer:
        _headphones(body)
    _collar(body, drummer)
    controls = {a: buildArm(actor, a, drummer, upper, lower) for a in [-1, 1]}

    rest = body.matrix_basis.copy()
    restInverse = rest.inverted()

    def pose(pelvis, lean, roll, twist):
        """Tilt the torso about the hips and carry the hips by pelvis.

        Both legs keep their ankles and segment lengths. If the pelvis would
        overstretch a leg, it sinks just enough, so no limb ever lengthens.
        """
        pelvis = Vector(pelvis)
        for leg in legs:
            reach = leg["hip"] + pelvis - leg["ankle"]
            limit = (leg["thigh"] + leg["shin"]) * 0.997
            if reach.length > limit:
                flat = reach.x * reach.x + reach.y * reach.y
                pelvis.z -= reach.z - math.sqrt(max(0.0, limit * limit - flat))
        pivot = Vector((0, 0, legs[0]["hip"].z)) + pelvis
        turn = Euler((lean, roll, twist)).to_matrix()
        body.location = pivot + turn @ (Vector((0, 0, z)) - pivot + pelvis)
        body.rotation_euler = turn.to_euler()
        for leg in legs:
            h = leg["hip"] + pelvis
            k = knee_point(h, leg["ankle"], leg["thigh"], leg["shin"], leg["pole"])
            place_leg(leg, h, k)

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
