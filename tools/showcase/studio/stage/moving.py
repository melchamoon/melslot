"""Build the common stage, then drive the instruments, lights and audience."""

build("cast3d")
build("bodies")
looping = camera_angle is not None
if looping:
    build("halo")

x1, y1 = -1.99, -0.11
x2, y2 = 1.72, -1.19
active = set(parts.objects)
build("kit")
drums = group("Kit", (x1, y1, 0))
cymbals = []
for ob in set(parts.objects) - active - {drums}:
    if ob.parent:
        continue
    ob.parent = drums
    if ob.name.startswith("Bronze"):
        ob.animation_data_clear()
        cymbals.append(ob)
drummer, beat, drumHand = musician(x1, y1 + 1.56, 2.953, True)
guitarist, riff, pickHand = musician(x2, y2, 2.512, False)
build("guitar")
root.parent = guitarist
root.scale = (0.48, 0.48, 0.48)
# Reflective stage and front footlights
cube((0, 0.13, -0.338), (55, 26, 0.126), deep)
cylinder((0, 0, -0.143), 5.52, 0.286, black, num=128)
for r, z, m in [
    (5.52, -0.092, pink),
    (5.52, -0.193, mint),
    (5.143, 0.001, purple),
    (4.992, 0.001, orange),
]:
    ring((0, 0, z), r, 0.023, m)
for i in range(71):
    a = pi * (i / 70 * 1.15 - 0.07)
    x = cos(a) * 5.38
    y = -sin(a) * 5.38
    cylinder((x, y, 0.013), 0.062, 0.063, mint if i % 2 else pink, bev=0.012, num=16)
for r, m, t in [
    (4.38, black, 0.16),
    (4.26, pink, 0.034),
    (4.75, steel, 0.053),
    (4.85, mint, 0.024),
    (5.13, purple, 0.081),
]:
    ring((0, 3.28, 1.03), r, t, m, front)
for i in range(65):
    a = (i / 64 * 1.07 - 0.035) * pi
    cylinder(
        (cos(a) * 4.58, 3.249, 1.03 + 4.58 * sin(a)),
        0.064,
        0.051,
        white if i % 4 == 0 else orange,
        front,
        0.01,
        12,
    )
for side in [-1, 1]:
    for i in range(3):
        x = side * (5.482 + i * 1.69)
        z = (2.61, 2.93, 1.983)[i]
        cube((x, 2.71, z - 0.24), (1.595, 1.24, 2 * z), black, 0.08)
        for zz in [z - 1.13, z + 0.58]:
            cylinder((x, 2.09, zz), 0.699, 0.21, headMaterial, front)
            ring((x, 1.998, zz), 0.651, 0.05, steel, front)
            ring((x, 1.94, zz), 0.56, 0.025, purple if i % 2 else pink, front)
            cylinder((x, 1.981, zz), 0.23, 0.127, steel, front, 0.044)
        for dx in [-0.738, 0.738]:
            cube((x + dx, 2.084, z - 0.2), (0.021, 0.02, z * 1.95), mint, 0)
    for i in range(6):
        x = side * (3.3 + i * 0.56)
        rod((x, 4, 0.07), (x * 2.44, 4.4, 8.294), 0.025, purple if i % 2 else pink)
rack = []
for i in range(47):
    x = (i - 23) * 0.398
    h = 2.4 + random.random() * 4.5
    b = group("Meter", (x, 5.52, 0))
    parent(cube((0, 0, h * 0.5), (0.269, 0.05, h), violet, 0.012), b)
    for j in range(6):
        parent(
            cube(
                (0, -0.044, h - 0.32 * j),
                (0.252, 0.047, 0.204),
                pink if j == 0 else purple if j % 2 else mint,
                0.014,
            ),
            b,
        )
    rack.append(b)
for d in range(2):
    for i in range(27):
        h = math.sin(i * 3.71 + d * 0.71) * 4.1 + 4.08
        star(
            ((i - 13) * 0.73, 6.5, h),
            random.uniform(0.02, 0.093),
            white if i % 2 else mint,
        )
# Audience glow sticks with pendulum-like waves
cheers = []
for j in range(105):
    x = random.uniform(-10, 10)
    y = random.uniform(-8.87, -5.81)
    ob = group("Glowstick", (x, y, 0.11 + random.random() * 0.54))
    parent(
        cylinder(
            (0, 0, 0.292),
            0.054,
            0.589,
            random.choice([pink, orange, mint, purple, white]),
            bev=0.021,
            num=12,
        ),
        ob,
    )
    ball((0.0, 0.0, 0.0), 0.092, black, ob)
    cheers.append((ob, x, y, random.random()))
# Stage lights
light((-4, -6, 6.4), (-1, 0, 2.4), 594, (0.68, 0.85, 1), 5)
light((3, -5, 4.56), (0, 0, 2.1), 484, (1, 0.75, 0.7), 3.9)
light((0, 0, 8.57), (0, 0, 1.5), 510, (1, 0.8, 0.62), 4.11)
light((-4.5, 2.71, 3.91), (-1, 0, 2.87), 1360, (0.03, 0.72, 1), 1.55)
light((4.3, 2.23, 3.5), (1, 0, 2.15), 1580, (1, 0.01, 0.32), 1.54)
keys = [
    light((x, -2.1, 4.2), (0, 0, 1.5), 300, m, 1.25)
    for x, m in [(-4.61, (0.036, 0.2, 1)), (5.39, (0.9, 0.05, 0.465))]
]
sparks = []
for j in range(136):
    ob = cube(
        (0, 0, 0),
        (0.076, 0.016, 0.133),
        random.choice([golden, mint, pink, orange, purple, white]),
        0.003,
    )
    sparks.append(
        (
            ob,
            random.uniform(-6.1, 6.1),
            random.uniform(-2.94, 2.7),
            random.uniform(4.92, 9.23),
            random.random() * 6,
            random.uniform(1.3, 4.4),
        )
    )


def clamp(t):
    return min(1, max(0, t))


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(t):
    t = clamp(t)
    return t * t * (3 - 2 * t)


# Each strike has a time and a surface. Interpolate between contacts;
# the upward arc belongs to the wrist and the rebound to the stick.
strikes = {-1: [], 1: []}
for n in range(-8, 113):
    beatTime = n / 4
    if looping:
        fill = 14 <= n % 32 <= 15 or 28 <= n % 32 <= 31
    else:
        fill = 8 <= beatTime < 12 or 18 <= beatTime < 20
    if fill:
        side = -1 if n % 2 else 1
        piece = "floor" if n % 8 >= 5 else "tom"
    elif n % 2:
        continue
    else:
        side = -1 if n % 4 == 0 else 1
        crash = n % 16 == 0 or (not looping and n == 88)
        piece = "crash" if crash else "snare" if side > 0 else "hat"
    if piece == "crash":
        target = Vector((side * 1.365, 0.193, 2.777))
    if piece == "snare":
        target = Vector((0.142, 0.521, 2.051))
    if piece == "tom":
        target = Vector((side * 0.518, -0.071, 2.49))
    if piece == "floor":
        target = Vector((side * 1.31, 0.19, 1.791))
    if piece == "hat":
        target = Vector((-0.861, 0.543, 2.271))
    target.y -= 1.56
    axis = Vector(
        ((target.x - side * 0.51) * 0.67, -0.714, target.z - 2.627 - 0.391)
    ).normalized()
    pos = target - 0.86 * axis
    strikes[side].append((beatTime, pos, axis))


def stroke(t, side):
    hits = strikes[side]
    for (start, a, x), (end, b, y) in zip(hits, hits[1:]):
        if start <= t < end:
            break
    k = (t - start) / (end - start)
    wave = sin(pi * k) ** 2
    speed = min(1, (end - start) * 1.32)
    grip = a.lerp(b, smooth(k))
    grip.z += 0.182 * wave * speed
    grip.y -= 0.464 * wave * speed
    grip.x += side * 0.175 * wave
    grip.y = min(grip.y, -0.29 - 0.605 * wave)
    stick = x.lerp(y, smooth(k))
    stick.z += 1.557 * wave * speed
    if t > 21.75:
        size = smooth((t - 21.75) / 1.427)
        grip = grip.lerp(Vector((side * 1.27, -0.59, 3.19)), size)
        stick = stick.lerp(Vector((side * 0.62, -0.17, 1)), size)
    return grip, stick


def play_guitar(t, swing, impact):
    root.rotation_euler = (
        0.09 + 0.061 * sin(t * pi / 2),
        -0.285 - 0.046 * sin(pi * t) - 0.594 * swing,
        0.121 * cos(pi * t / 2),
    )
    root.location = (
        0.274 + 0.03 * cos(pi * t / 2),
        -0.516 - 0.038 * impact,
        1.386 + 0.056 * math.cos(pi * t / 2) + 0.323 * swing,
    )

    def finger(x, y, z):
        return Vector(root.location) + root.rotation_euler.to_matrix() @ Vector(
            (x * 0.48, y * 0.48, z * 0.48)
        )

    p = cos(pi * t * 4 + 0.34)
    spectral = sin(t * pi * 0.25) * 0.367 + 0.816
    picking = finger(-1.657, -0.613, 0.324 * p)
    if t > 21.83:
        reach = smooth((t - 21.83) / 1.36)
        picking = picking.lerp(Vector((-1.21, -0.524, 3.03)), reach)
    pickHand[-1]((-0.494, 0, 2.171), picking, (0.156 * p, -0.15, 0.22))
    pickHand[1](
        (0.494, 0, 2.171),
        finger(spectral, -0.366, -0.105),
        (0.084, root.rotation_euler.y, -0.03),
    )


def play_drums(t, turn):
    dWink = (
        1
        if 0.93 < t < 1.68 or 18.2 < t < 19.1
        else 2
        if 9.88 < t < 10.21 or 22.3 < t < 22.72
        else -1
    )
    beat(t, turn, 0.113 + 0.07 * cos(pi * t), dWink)
    for side in [-1, 1]:
        grip, stick = stroke(t, side)
        drumHand[side]((side * 0.483, 0, 2.602), grip, grip + stick)
    for ob in cymbals:
        side = 1 if ob.location.x > 0 else -1
        if side < 0:
            phase = t % 4
        elif looping:
            phase = (t + 1) % 8
        else:
            phase = t - 20 if t >= 20 else 3
        amp = (
            0.18 * math.exp(-2.81 * phase) * sin(phase * 14.1)
            if abs(ob.location.x) < 2
            else 0
        )
        ob.rotation_euler = (0.088, side * 0.204 + amp, 0)


def move_stage(t, impact):
    for i, key in enumerate(keys):
        key.data.energy = 62 + 383 * max(0, cos(pi * t + i * pi)) ** 4
    wave = t * pi * 0.5 if looping else t * 1.88
    for i, bar in enumerate(rack):
        bar.scale.z = 0.875 + 0.188 * cos(wave + 0.317 * i) + 0.073 * impact
    for ob, x, y, s in cheers:
        ob.location.z = 0.563 + 0.24 * cos(pi * t + s * 0.689) + 0.168 * s
        ob.rotation_euler = (
            0.048 + 0.296 * s,
            cos(x * 0.41 + pi * t * 0.5 + s * 0.5) * 0.601,
            0.16 * s,
        )
    for ob, x, y, z, a, v in sparks:
        phase = (t - 17.41) / 2.4
        ob.location = (
            x + 0.361 * sin(a + phase * 2),
            y,
            z - phase * v + 0.084 * sin(phase * 5 + a),
        )
        ob.rotation_euler = (a + phase * v * 1.62, a + phase * v, a + phase * 2)
        ob.hide_render = looping or t < 17.41
