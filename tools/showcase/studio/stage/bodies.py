"""Shared character rig for the live loops, high five and concert."""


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


def buildArm(actor, a, sleeve, drummer, standing):
    up = joint((0, 0, 0), (1, 2, 3), 0.19, sleeve, actor)
    elbow = ball((0, 0, 0), 0.19, sleeve, actor)
    low = joint((0, 0, 0), (1, 2, 3), 0.163, sleeve, actor)
    cuff = joint((0, 0, 0), (1, 2, 3), 0.174, ink, actor)
    band = joint((0, 0, 0), (1, 2, 3), 0.182, lemon if drummer else pearl, actor)
    if drummer:
        stripe = joint((0, 0, 0), (1, 2, 3), 0.203, ink, actor)
    else:
        stripe = joint((0, 0, 0), (1, 2, 3), 0.203, pearl, actor)
    hand = group("Grip", (0, 0, 0), actor)
    if standing:
        empty_hand(hand, a, drummer)
    elif not drummer and a == 1:
        ball((0, 0.036, -0.032), (0.144, 0.087, 0.137), skin, hand)
        for i in range(4):
            x = (i - 1.5) * 0.065
            path(
                [
                    (x, 0.016, -0.071),
                    (x, -0.081, -0.067),
                    (x, -0.093, 0.037 - (i * 0.014)),
                ],
                0.034,
                skin,
                hand,
                [0.99, 1, 0.81],
            )
            ball((x, -0.093, 0.037 - (i * 0.014)), 0.029, skin, hand)
        ball((0.076, 0.029, 0.074), (0.066, 0.044, 0.102), skin, hand)
    else:
        ball((0, 0, 0), (0.138, 0.125, 0.143), skin, hand)
        for i in range(4):
            z = (i - 1.5) * 0.051
            ball((-0.018 * a, -0.099, z), (0.088, 0.041, 0.038), skin, hand)
        ball((-0.101 * a, -0.069, 0.048), (0.076, 0.057, 0.091), skin, hand)
        if not drummer:
            parent(
                cylinder(
                    (0.083, -0.079, -0.065), 0.069, 0.018, golden, front, 0.012, 3
                ),
                hand,
            )
    stick = None
    if drummer and not standing:
        stick = group("Stick", (0, 0, 0), actor)
        parent(cylinder((0, 0, 0.252), 0.035, 1.027, umber, bev=0.012), stick)
        parent(cylinder((0, 0, 0.22), 0.036, 0.047, ink, bev=0.003), stick)
        parent(cylinder((0, 0, 0.771), 0.024, 0.13, umber, bev=0.006), stick)
        ball((0, 0, 0.86), (0.032, 0.032, 0.043), pearl, stick)

    def follow(shoulder, wrist, tip):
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
        bind(cuff, e.lerp(v, 0.73), e.lerp(v, 0.88))
        bind(band, e.lerp(v, 0.65), e.lerp(v, 0.71))
        bind(stripe, u.lerp(e, 0.36), u.lerp(e, 0.51))
        hand.location = v
        if stick:
            stick.location = v
            stick.rotation_euler = (Vector(tip) - v).to_track_quat("Z", "Y").to_euler()
            hand.rotation_euler = (0.23, -a * 0.3, -a * 0.18)
        else:
            hand.rotation_euler = tip

    return follow


def musician(x, y, z, drummer, *, standing=False):
    seated = drummer and not standing
    actor = group("Drums" if drummer else "Guitar", (x, y, 0))
    body = group("Shoulders", (0, 0, z), actor)
    head, eyes, tails, mouth = pop(body, drummer)
    uniform = bubble if drummer else coat
    ball((0, 0.018, -0.678), (0.487, 0.306, 0.687), ink, body)
    parent(cylinder((0, 0, -0.088), 0.216, 0.34, skin), body)
    parent(cylinder((0, -0.043, -0.168), 0.243, 0.082, ink), body)
    parent(ring((0, -0.292, -0.206), 0.052, 0.014, golden, front), body)
    # star graphic and zip jacket with turned-up collar
    parent(star((0, -0.323, -0.638), 0.216, lemon if drummer else pearl), body)
    parent(star((0, -0.345, -0.638), 0.128, uniform), body)
    ball((0, 0.141, -0.235), (0.629, 0.368, 0.288), uniform, body)
    for a in [-1, 1]:
        shoulder = ball(
            (a * 0.432, 0.031, -0.355), (0.268, 0.323, 0.252), uniform, body
        )
        path(
            [
                (a * 0.193, -0.149, -0.195),
                (a * 0.324, -0.177, -0.393),
                (a * 0.387, -0.1, -0.822),
                (a * 0.292, -0.166, -1.13),
            ],
            0.18,
            uniform,
            body,
            [0.62, 1, 1.08, 0.91],
        )
        path(
            [
                (a * 0.138, -0.257, -0.205),
                (a * 0.229, -0.351, -0.414),
                (a * 0.28, -0.25, -0.865),
                (a * 0.2, -0.307, -1.173),
            ],
            0.027,
            lemon if drummer else pearl,
            body,
        )
        if drummer:
            parent(
                cylinder((a * 0.411, -0.237, -0.266), 0.162, 0.146, black, front), body
            )
            parent(ring((a * 0.411, -0.319, -0.266), 0.129, 0.013, lemon, front), body)
            parent(
                cylinder((a * 0.411, -0.321, -0.266), 0.106, 0.018, steel, front), body
            )
        else:
            path(
                [
                    (a * 0.302, -0.243, -0.17),
                    (a * 0.422, -0.289, -0.33),
                    (a * 0.431, -0.29, -0.57),
                ],
                0.018,
                pearl,
                body,
            )
            ball((a * 0.431, -0.29, -0.57), 0.024, golden, body)
    parent(cylinder((0, 0, -1.196), 0.48, 0.172, black), body)
    parent(ring((0, 0, -1.198), 0.476, 0.023, golden if drummer else steel), body)
    parent(cube((0, -0.489, -1.194), (0.197, 0.062, 0.141), steel, 0.018), body)
    for a in [-1, 1]:
        if seated:
            hip = Vector((a * 0.251, 0, z - 1.28))
            knee = Vector((a * 0.48, -0.63, 0.97))
            ankle = Vector((a * 0.41, -0.776, 0.28))
        else:
            hip = Vector((a * 0.248, 0, z - 1.217))
            knee = Vector((a * 0.415, -0.125, 0.708))
            ankle = Vector((a * 0.566, 0.03 + a * 0.258, 0.247))
        ball(hip, 0.24, ink, actor)
        joint(hip, knee, 0.203, ink, actor)
        ball(knee, 0.197, ink, actor)
        path(
            [
                tuple(hip + Vector((a * 0.168, -0.12, 0.03))),
                tuple(knee + Vector((a * 0.152, -0.116, 0.01))),
                tuple(ankle + Vector((a * 0.116, -0.071, 0.02))),
            ],
            0.019,
            uniform,
            actor,
        )
        joint(knee, ankle, 0.151, black, actor)
        joint(knee.lerp(ankle, 0.55), ankle, 0.167, uniform, actor)
        joint(knee.lerp(ankle, 0.45), knee.lerp(ankle, 0.57), 0.17, pearl, actor)
        foot = group("Boot", (ankle.x, ankle.y, 0.126), actor)
        foot.rotation_euler.z = a * 0.26
        parent(cube((0, -0.092, 0), (0.465, 0.755, 0.156), pearl, 0.063), foot)
        ball((0, -0.083, 0.116), (0.223, 0.378, 0.158), uniform, foot)
        ball((0, -0.343, 0.101), (0.193, 0.155, 0.119), pearl, foot)
        for j in range(3):
            path(
                [
                    (-0.115, -0.163 - 0.036 * j, 0.256 - 0.012 * j),
                    (0, -0.174 - 0.036 * j, 0.277 - 0.012 * j),
                    (0.115, -0.163 - 0.036 * j, 0.256 - 0.012 * j),
                ],
                0.012,
                pearl,
                foot,
            )
    if seated:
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
    else:
        path(
            [
                (0.353, 0.018, -0.1),
                (0.33, -0.268, -0.24),
                (0.016, -0.407, -0.634),
                (-0.482, -0.14, -1.098),
            ],
            0.083,
            black,
            body,
        )
        path(
            [
                (0.342, 0.012, -0.02),
                (0.318, -0.353, -0.24),
                (0.004, -0.482, -0.634),
                (-0.482, -0.185, -1.142),
            ],
            0.012,
            steel,
            body,
        )
    controls = {a: buildArm(actor, a, uniform, drummer, standing) for a in [-1, 1]}
    lids = []
    for i, e in enumerate(eyes):
        lid = group("Arc", e.location, head.children[0])
        lid.rotation_euler.z = e.rotation_euler.z
        path(
            [(-0.196, -0.022, -0.029), (0, -0.047, 0.074), (0.196, -0.022, -0.029)],
            0.031,
            ink,
            lid,
            [0.33, 1, 0.33],
        )
        lids.append(lid)

    # A closed eight-beat loop must have the same hair and shoulder pose
    # on either side of its seam. The other scenes have a finite ending.
    loop = camera_angle is not None
    sway, twist = (0.5, 0.5) if loop else (0.52, 0.53)

    def dance(beat, turn, nod, smile):
        impact = (
            (0.5 + 0.5 * cos(beat * pi * 2)) ** 2.21
            if loop
            else math.exp(-4 * (beat % 1))
        )
        body.location.z = z - 0.058 * impact
        body.rotation_euler.y = 0.048 * sin(pi * beat / 2)
        body.location.x = 0.061 * sin(pi * beat / 2)
        head.rotation_euler = (
            nod - 0.094 * impact,
            0.079 * sin(beat * pi * 0.5 + 0.5),
            turn,
        )
        for i, tail in enumerate(tails):
            tail.rotation_euler = (
                0.106 * sin(beat * pi * sway),
                (0.07 + i * 0.029) * cos(beat * pi * 0.5)
                - 0.12 * math.cos(beat * pi * 2 - 0.71),
                0.12 * sin(beat * pi * twist),
            )
        mouth.scale = (1 + 0.086 * impact, 1, 0.78 + 0.36 * cos(beat * pi))
        for i, e in enumerate(eyes):
            closed = smile in (i, 2)
            e.scale = (0.0, 0.0, 0.0) if closed else (1, 1, 1)
            lids[i].scale = (1, 1, 1) if closed else (0.0, 0.0, 0.0)

    return actor, dance, controls


headMaterial = head
