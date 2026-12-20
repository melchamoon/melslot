"""Build the common stage, then drive the instruments, lights and audience."""

from mathutils import Euler, Matrix

build("cast3d")
build("bodies")
build("halo")
build("portrait")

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
# A black strap from the upper horn over her left shoulder, across her back
# to the end pin: flat pieces laid between points on the guitar and torso
# every frame, so it never doubles a line painted on the chest.
strapLeather = mat("Strap", (0.012, 0.012, 0.014), 0, 0.88)
strap = [parent(cube((0, 0, 0), (1, 1, 1), strapLeather, 0.0), guitarist) for _ in range(5)]
# The red-orange pick sticks out from under the picking hand on the string side.
pickRed = mat("Pick", (0.95, 0.16, 0.025), 0, 0.3)
pickMesh = bp.data.meshes.new("Pick")
pickMesh.from_pydata(
    [(0.13 * sin(a) * (1 + 0.35 * cos(3 * a)), 0, 0.13 * cos(a) * (1 + 0.35 * cos(3 * a)))
     for a in (2 * pi * i / 36 for i in range(36))],
    [],
    [tuple(range(36))],
)
pick = bp.data.objects.new("Pick", pickMesh)
parts.objects.link(pick)
pick.modifiers.new("Body", "SOLIDIFY").thickness = 0.03
finish(pick, pickRed, 0.008)
pick.parent = guitarist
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


def clamp(t):
    return min(1, max(0, t))


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(t):
    t = clamp(t)
    return t * t * (3 - 2 * t)


def loop(keys, t, period=8):
    """Periodic Catmull-Rom through (beat, value) keys.

    Every pose channel is a pure function of the beat, so t = 8 and t = 0
    share both position and velocity.
    """
    t %= period
    n = len(keys)
    i = max(j for j in range(n) if keys[j][0] <= t) if t >= keys[0][0] else -1

    def key(j):
        time, value = keys[j % n]
        return time + period * (j // n), value

    (t0, v0), (t1, v1), (t2, v2), (t3, v3) = key(i - 1), key(i), key(i + 1), key(i + 2)
    m1 = (v2 - v0) / (t2 - t0) * (t2 - t1)
    m2 = (v3 - v1) / (t3 - t1) * (t2 - t1)
    s = (t - t1) / (t2 - t1)
    return (
        (2 * s**3 - 3 * s**2 + 1) * v1
        + (s**3 - 2 * s**2 + s) * m1
        + (-2 * s**3 + 3 * s**2) * v2
        + (s**3 - s**2) * m2
    )


def pulse(t, at, rise, fall, period=8):
    """A periodic hit envelope: quick rise before at, then a decay."""
    d = (t - at + period / 2) % period - period / 2
    if d < 0:
        return smooth(1 + d / rise)
    return math.exp(-d / fall) * smooth(1 - d / (period / 2))


# Each strike has a time and a surface. Interpolate between contacts;
# the upward arc belongs to the wrist and the rebound to the stick.
TIP = 0.86
strikes = {-1: [], 1: []}
for n in range(-8, 113):
    beatTime = n / 4
    fill = 14 <= n % 32 <= 15 or 28 <= n % 32 <= 31
    if fill:
        side = -1 if n % 2 else 1
        piece = "floor" if n % 8 >= 5 else "tom"
    elif n % 2:
        continue
    else:
        side = -1 if n % 4 == 0 else 1
        crash = n % 16 == 0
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
        # Toward the player's edge of the hi-hat, clear of the crash above it.
        target = Vector((-0.8, 0.8, 2.271))
    target.y -= 1.56
    axis = Vector(
        ((target.x - side * 0.51) * 0.67, -0.714, target.z - 2.627 - 0.391)
    ).normalized()
    strikes[side].append((beatTime, target, axis, piece))

# How far the stick and the forearm travel before each kind of hit.
# Wind-up per piece: how far the stick winds up, how high the hand rises,
# how far it draws back toward the body, how far out from the middle it
# opens, and where the stick points at the top: how high above the drum it
# aims, how far out and how far back toward the player. The tip leaves the
# drum straight up, so it lifts out over the rims and toms, leans out past
# the big head at the top, and drops straight back down onto the drum. The
# hi-hat and floor tom sit under the crashes, so their sticks first swing
# out and back from under the plate, rise beside it, and come back down
# beside it before they slip under it again.
LIFT = {
    "crash": (1.0, 0.55, 0.45, 0.0, 0, 0, 0),
    "floor": (1.0, 0.15, 0.4, 0.0, 1.2, 0.5, 0.8),
    "tom": (1.0, 0.2, -0.1, 0.3, 1.5, 0.6, 0.0),
    "snare": (0.95, 0.12, -0.1, 0.3, 1.6, 0.6, 0.0),
    "hat": (0.8, 0.2, 0.3, 0.95, 1.4, 0.8, 0.6),
}
UNDER = {"hat", "floor"}


# The drummer's head and hair cap in rest body space (center, radii), with
# room for the stick, the hand and the nod.
HEAD = [
    (Vector((0.05, -0.22, 3.8)), Vector((0.99, 0.91, 0.95))),
    (Vector((0.05, -0.16, 4.0)), Vector((1.08, 1.08, 1.08))),
]


# Drum shells in kit space (top-head center, axis, radius, depth), from kit.py.
SHELLS = []
for _side in (-1, 1):
    for _pos, _r, _d, _rot, _deep in (
        ((_side * 0.515, -0.05, 2.11), 0.46, 0.59, (0.23, _side * -0.17, _side * 0.04), 0.6),
        ((_side * 1.44, 0.19, 1.32), 0.57, 0.82, (0.12, _side * -0.1, 0), 1.05),
    ):
        _turn = Euler(_rot).to_matrix()
        SHELLS.append((Vector(_pos) + _turn @ Vector((0, 0, _d / 2 + 0.018)), _turn @ Vector((0, 0, 1)), _r, _deep))
_turn = Euler((0.051, 0, 0)).to_matrix()
SHELLS.append((Vector((0.016, 0.56, 1.899)) + _turn @ Vector((0, 0, 0.126)), _turn @ Vector((0, 0, 1)), 0.432, 0.25))


def shell_gap(side, grip, stick):
    """How deep the stick reaches inside a drum shell, below its head."""
    worst = 0
    for i in range(9):
        p = grip + TIP * (0.35 + 0.65 * i / 8) * stick + Vector((0, 1.56, 0))
        for center, axis, radius, deep in SHELLS:
            d = (p - center).dot(axis)
            if -deep < d < 0 and ((p - center) - axis * d).length < radius + 0.04:
                worst = max(worst, min(-d, d + deep))
    return worst


def head_gap(side, grip, stick):
    """Positive when the hand or the stick reaches into the head or hair."""
    back = drumRig["frame"](Matrix.Identity(4)).inverted()
    worst = 0
    for center, radii in HEAD:
        for i, pad in ((0, 0.05), (2, 0), (4, 0), (6, 0), (8, 0), (10, 0)):
            q = back @ (grip + TIP * i / 10 * stick) - center
            d = Vector((q.x / (radii.x + pad), q.y / (radii.y + pad), q.z / (radii.z + pad)))
            worst = max(worst, 1 - d.length)
    return worst


# Wind-up scale per stroke, fitted once per stroke so that its whole swing
# stays clear; a constant scale keeps the swing smooth from hit to hit.
windups = {}


def styled(piece, lifted):
    """How far a stick lifted by this much has swung aside and up for a piece.

    Over an open drum or a plate it rises straight up and only then leans
    out; under a crash it first swings out and back, then rises.
    """
    if piece in UNDER:
        return lifted ** 0.5, lifted * lifted
    return lifted * lifted, lifted


def segment(side, t):
    """The swing between the two hits around beat t, with its wind-up open.

    Returns (key, kind, start, gap, posed, plate, samples, crashy); swings
    of the same kind repeat the same move. posed(k, s, g)
    gives the grip and stick direction at fraction k of the swing, with the
    stick's turn scaled by s and the hand's rise by g.
    """
    hits = strikes[side]
    for (start, a, x, origin), (end, b, y, piece) in zip(hits, hits[1:]):
        if start <= t < end:
            break
    gap = end - start
    # Moves to or from the toms and the crash pass rims and plates.
    wide = bool({origin, piece} & {"floor", "crash", "tom"})
    swing, height, back, beside, above, out, behind = LIFT[piece]
    room = min(1, (0.45 if piece == "crash" else 0.3) + gap * 0.9)
    # Going down to a lower surface, clear the upper one sideways first;
    # going up, rise first. Plates and rims stay outside the stick's path.
    drop = clamp(abs(b.z - a.z) / 0.25) if wide else 0
    # Leaving the floor tom for an open drum, first come out from under the
    # crash plate, then rise.
    leave = origin == "floor" and piece not in UNDER and piece != "crash"
    start_ = a - TIP * x
    span = (b - TIP * y) - start_
    # Long moves between drums arc up and back toward the body, over the
    # rims of the drums in between.
    travel = min(1, (b - a).length) * min(1, gap * 2) * wide
    # Coming out from under the crash toward the snare, the hand stays out in
    # front; pulled back it would fold the arm against the shoulder.
    toward = 0.42 if {origin, piece} & {"floor", "crash"} and not leave else 0.1
    # Up to the crash the stick turns up and out about the wrist, so it
    # rounds the plate's rim from below as the hand rises.
    crashy = piece == "crash"

    def posed(k, s, g=None):
        g = s if g is None else g
        # Every swing rises and falls at the same even pace, leaving each
        # head as fast as it lands: a steady loop with no accents.
        wave = sin(pi * clamp(k))
        turn = swing * room * wave * s
        arm = wave
        ease = smooth(k)
        early = lerp(ease, smooth(k / 0.6), drop)
        late = lerp(ease, smooth((k - 0.3) / 0.7), drop)
        if b.z < a.z:
            across, rise = early, lerp(ease, clamp((k - 0.3) / 0.7) ** 2, drop)
        elif leave:
            across, rise = early, late
        else:
            across, rise = late, early
        grip = start_ + Vector((span.x * across, span.y * across, span.z * rise))
        grip += Vector((side * 0.05 * arm, toward * travel * arm, 0.2 * travel * arm))
        aim = x.lerp(y, across).normalized()
        # The hand rises and opens out beside the big head.
        rise_ = height * room * g * arm
        wide_ = max(0.0, beside - side * grip.x)
        hand = grip + Vector((side * wide_ * room * g * arm, back * rise_, rise_))
        if crashy:
            up = (Vector((0, 0, 1)) - aim * aim.z).normalized()
            lift = (up + Vector((side * 0.5 * wave * wave, 0, 0))).normalized()
            angle = 2.4 * turn
            return hand, (aim * cos(angle) + lift * sin(angle)).normalized()
        # The stick points at a spot over the drum. Leaving a drum or a plate
        # it first comes off the way that one is struck, and nears the next
        # one the way that one is.
        lifted = turn / swing
        leaving = styled(origin, lifted)
        nearing = styled(piece, lifted)
        aside, up_ = (lerp(p, q, ease) for p, q in zip(leaving, nearing))
        spot = a.lerp(b, across) + Vector((side * out * aside, behind * aside, above * up_))
        return hand, (spot - hand).normalized()

    # Over the floor tom the stick stays below the crash plate; elsewhere it
    # goes around the plate's rim, never through it.
    plate = plate_gap if "floor" in (origin, piece) and not crashy else plate_touch
    samples = None
    if crashy:
        # The quick swing up from under the crash to its top cannot round
        # the rim in four frames; it only has to clear the plate on the
        # frames the video shows.
        frames = [n / 15 for n in range(math.ceil(start * 15), math.ceil(end * 15))]
        samples = [(f - start) / gap for f in frames if start < f]
    kind = (side, origin, piece, round(gap, 3))
    return (side, round(start % 8, 4)), kind, start, gap, posed, plate, samples, crashy


def prepare_windups():
    """Fit every swing of the loop once, then give each kind of swing the
    smallest wind-up any of its repeats allows, so repeats look the same."""
    fitted = {}
    for side in (-1, 1):
        for hit in strikes[side]:
            if not 0 <= hit[0] < 8:
                continue
            key, kind, start, gap, posed, plate, samples, crashy = segment(side, hit[0] + 1e-6)
            fitted[key] = (kind, fit_windup(side, start, gap, posed, plate, samples, crashy, crashy))
    for key, (kind, _) in fitted.items():
        same = [w for k, w in fitted.values() if k == kind]
        windups[key] = (min(w[0] for w in same), min(w[1] for w in same))


def stroke(t, side):
    """Grip and stick direction in drummer space at beat t."""
    if not windups:
        prepare_windups()
        pose_drummer(t)
        sway_cymbals(t)
    key, _, start, gap, posed, _, _, _ = segment(side, t)
    return posed((t - start) / gap, *windups[key])


def plate_sides(side, grip, stick):
    """Which side of its crash plate each part of the stick is on, if over it."""
    sides = []
    for ob in _plates(side):
        for i in (4, 7, 10):
            h, u = above_plate(ob, grip + TIP * i / 10 * stick)
            sides.append(h > 0 if u < 1 else None)
    return sides


def fit_windup(side, start, gap, posed, plate, samples=None, through=False, least=False):
    """Largest wind-up of the stick and of the hand whose whole swing stays clear.

    With least, the smallest clear one instead: the quick upswing to the
    crash then stays as even as the other strokes.

    Along the swing the stick may not reach further into the head, the
    shells or the plates than the plain path between the hits does, and
    may not pass from one side of a plate to the other inside its rim
    unless it may go through between samples. The stick's turn counts
    double the hand's rise in choosing the best.
    """
    if samples is None:
        samples = [i / 24 for i in range(1, 24)]
    # On the frames the video shows, the stick may never lie across a plate.
    shown = {
        round((n / 15 - start) / gap, 6)
        for n in range(math.ceil(start * 15), math.ceil((start + gap) * 15))
        if n / 15 > start
    }
    samples = sorted(set(samples) | shown)
    checks = (plate, head_gap, shell_gap)
    slack = 1e-4
    scales = [(f / 10, g / 4) for f in range(11) for g in range(5)]
    ok = [True] * len(scales)
    last = [None] * len(scales)
    for k in samples:
        moment = (start + k * gap) % 8
        pose_drummer(moment)
        sway_cymbals(moment)
        plain = posed(k, 0)
        limits = [max(0, check(side, *plain)) + slack for check in checks]
        for n, (f, g) in enumerate(scales):
            if not ok[n]:
                continue
            pose = posed(k, f, g)
            if any(check(side, *pose) > limit for check, limit in zip(checks, limits)):
                ok[n] = False
                continue
            if k in shown and lies_across(*pose):
                ok[n] = False
                continue
            sides = plate_sides(side, *pose)
            if not through and last[n] is not None and any(
                p is not None and q is not None and p != q for p, q in zip(sides, last[n])
            ):
                ok[n] = False
                continue
            last[n] = sides
    good = [fg for fg, fine in zip(scales, ok) if fine]
    pick = min if least else max
    return pick(good, key=lambda fg: (fg[0] + 0.5 * fg[1], fg[1]), default=(0.0, 0.0))


def sway_cymbals(t):
    for ob in cymbals:
        side = 1 if ob.location.x > 0 else -1
        phase = t % 4 if side < 0 else (t + 1) % 8
        amp = (
            0.18 * math.exp(-2.81 * phase) * sin(phase * 14.1)
            if abs(ob.location.x) < 2
            else 0
        )
        ob.rotation_euler = (0.088, side * 0.204 + amp, 0)


# Upper face of the lathed cymbal (radius fraction, height / radius).
PLATE = [(0.0, 0.125), (0.07, 0.13), (0.13, 0.112), (0.18, 0.075), (0.22, 0.05),
         (0.45, 0.038), (0.8, 0.01), (1.0, 0.0)]


def above_plate(ob, point):
    """Height of a drummer-space point over a crash plate, and its rim fraction."""
    local = ob.matrix_basis.inverted() @ (point + Vector((0, 1.56, 0)))
    u = math.hypot(local.x, local.y) / 0.76
    for (u0, v0), (u1, v1) in zip(PLATE, PLATE[1:]):
        if u <= u1:
            return local.z - 0.76 * lerp(v0, v1, (u - u0) / (u1 - u0)), u
    return local.z, u


def _plates(side):
    for ob in cymbals:
        if abs(ob.location.x) < 2 and (ob.location.x > 0) == (side > 0):
            yield ob


def lies_across(grip, stick):
    """True when the stick touches or passes through either crash plate."""
    for ob in cymbals:
        if abs(ob.location.x) > 2:
            continue
        heights = []
        for i in range(11):
            h, u = above_plate(ob, grip + TIP * i / 10 * stick)
            if u <= 1:
                heights.append(h)
        if heights and min(heights) < 0.02 and max(heights) > -0.02 and min(heights) <= 0:
            return True
    return False


def plate_gap(side, grip, stick):
    """How far the stick rises into the 0.06 band under its crash plate."""
    push = 0
    for ob in _plates(side):
        for i in range(11):
            h, u = above_plate(ob, grip + TIP * i / 10 * stick)
            push = max(push, (h + 0.06) * smooth((1.2 - u) / 0.12))
    return push


def plate_touch(side, grip, stick):
    """Positive when the stick passes through or grazes its crash plate."""
    worst = 0
    for ob in _plates(side):
        last = None
        for i in range(11):
            h, u = above_plate(ob, grip + TIP * i / 10 * stick)
            # The tip itself meets the plate from above on a crash hit.
            if u < 1 and (i < 10 or h < 0):
                worst = max(worst, 0.05 - abs(h))
            if last is not None and (h > 0) != (last[0] > 0) and min(u, last[1]) < 1.05:
                worst = max(worst, 0.05)
            last = (h, u)
    return worst


def under_plates(t, side, grip, stick):
    """Between hits below a crash, keep the whole stick under its plate."""
    hits = strikes[side]
    for (start, _, _, a), (end, _, _, b) in zip(hits, hits[1:]):
        if start <= t < end:
            break
    # Only over the floor toms does the stick keep under the plate; the
    # hi-hat stick swings out around the rim instead.
    if b == "crash" or "floor" not in (a, b):
        return grip
    push = 0
    for ob in cymbals:
        if abs(ob.location.x) > 2 or (ob.location.x > 0) != (side > 0):
            continue
        for i in range(11):
            h, u = above_plate(ob, grip + TIP * i / 10 * stick)
            push = max(push, (h + 0.06) * smooth((1.2 - u) / 0.12))
    return grip - Vector((0, 0, push))


def stick_tip(t, side):
    grip, stick = stroke(t, side)
    return grip + TIP * stick


drumRig = drumHand
guitarRig = pickHand


def drum_body(t):
    """Seated torso of the original loop: a dip on every beat and a slow sway
    about the shoulders' own origin, while the hips stay on the stool."""
    impact = (0.5 + 0.5 * cos(2 * pi * t)) ** 2.21
    return 0.061 * sin(pi * t / 2), -0.058 * impact, 0.048 * sin(pi * t / 2), impact


def pose_drummer(t):
    dx, dz, roll, _ = drum_body(t)
    drumRig["sway"](dx, dz, roll)


STRUM_BIAS = 0.06
# The guitar is slimmed to three quarters of its depth toward its back
# (y 0.185), which stays against the player; the front and strings come in.
GUITAR_BACK = 0.185
GUITAR_DEPTH = 0.75
THIN = (
    Matrix.Translation((0, GUITAR_BACK, 0))
    @ Matrix.Diagonal((1, GUITAR_DEPTH, 1, 1))
    @ Matrix.Translation((0, -GUITAR_BACK, 0))
)


def thin_y(y):
    """Depth of a guitar point once the guitar is slimmed."""
    return GUITAR_BACK + GUITAR_DEPTH * (y - GUITAR_BACK)


def play_guitar(t, swing, impact):
    """Hips first, then the guitar on the torso, then both hands on it."""
    accent = pulse(t, 0, 0.1, 0.3) + pulse(t, 4, 0.1, 0.3)
    stomp = pulse(t, 7.97, 0.45, 0.2)
    sink = loop(
        [
            (0.0, -0.06), (0.35, -0.03), (1.0, -0.02), (2.0, -0.04),
            (2.6, -0.075), (3.2, -0.03), (3.9, -0.015), (4.4, -0.02),
            (5.2, -0.05), (6.0, -0.03), (7.0, -0.025), (7.6, -0.065),
        ],
        t,
    )
    sink -= 0.02 * accent
    shiftX = loop(
        [
            (0.0, -0.03), (0.8, 0.0), (1.6, -0.07), (2.6, -0.075),
            (3.6, 0.045), (4.4, 0.05), (5.6, 0.0), (6.8, 0.01), (7.6, -0.04),
        ],
        t,
    )
    shiftY = loop(
        [
            (0.0, -0.03), (1.0, 0.0), (2.4, -0.035), (3.6, -0.03),
            (4.4, -0.02), (5.6, 0.0), (7.0, 0.0), (7.7, -0.04),
        ],
        t,
    )
    lean = loop(
        [
            (0.0, 0.07), (0.6, 0.03), (2.0, 0.04), (2.6, 0.07), (3.3, -0.06),
            (3.9, -0.13), (4.4, -0.12), (5.2, -0.02), (6.4, 0.03), (7.4, 0.04),
            (7.8, 0.09),
        ],
        t,
    )
    roll = -0.9 * shiftX
    twist = 0.05 * sin(pi * t / 4) - 0.6 * shiftX
    guitarRig["pose"](Vector((shiftX, shiftY, sink)), lean, roll, twist)
    def tilt(lift):
        return Euler(
            (
                0.09 + 0.061 * sin(t * pi / 2),
                -0.285 - 0.04 * accent - 0.5 * lift,
                0.121 * cos(pi * t / 2),
            )
        ).to_matrix()

    # Raise the neck about the strumming point so the picking hand stays
    # within reach of the shoulder, then lift the whole guitar a little.
    pivot = Vector((-1.657, -0.613, 0)) * 0.48
    held = tilt(swing).to_4x4()
    held.translation = Vector(
        (
            0.274 + 0.03 * cos(pi * t / 2),
            -0.516 - 0.03 * impact - 0.02 * stomp,
            1.386 + 0.04 * cos(pi * t / 2) + 0.15 * swing,
        )
    ) + (tilt(0) - tilt(swing)) @ pivot
    # The 0.48 scale is applied once, here, for the guitar and both hands.
    placed = guitarRig["frame"](held) @ Matrix.Scale(0.48, 4)
    root.matrix_basis = placed @ THIN

    def guitar_point(x, y, z):
        return placed @ Vector((x, y, z))

    # Sixteenth-note strums: down on each eighth, up on each sixteenth.
    # Accents travel further and snap across; the let-ring after the high
    # chord keeps the hand nearly still.
    reach = loop(
        [
            (0.0, 0.3), (0.5, 0.25), (1.0, 0.2), (3.0, 0.2), (3.5, 0.25),
            (4.0, 0.32), (4.5, 0.12), (5.5, 0.14), (6.2, 0.2), (7.2, 0.2),
            (7.6, 0.32),
        ],
        t,
    )
    snap = 0.7 + 0.8 * (accent + stomp)
    p = math.tanh(snap * -sin(4 * pi * t)) / math.tanh(snap)
    # The round hand rests on the strings (y -0.375 before thinning) instead
    # of sinking through them into the body.
    picking = guitar_point(-1.657, thin_y(-0.375) - 0.365, reach * p + STRUM_BIAS)
    # Fretting hand: hold a shape, then slide to the next one late in the beat.
    shapes = [0.6, 0.6, 0.92, 0.92, 1.12, 1.12, 0.82, 0.68]
    b = int(t // 1) % 8
    fret = lerp(shapes[b], shapes[(b + 1) % 8], smooth((t % 1 - 0.72) / 0.24))
    guitarRig[-1](guitarRig["carry"]((-0.494, 0, 2.171)), picking)
    pick.matrix_basis = placed @ Matrix.Translation(
        (-1.657 - 0.26, thin_y(-0.375) - 0.05, reach * p + STRUM_BIAS - 0.2)
    ) @ Matrix.Rotation(0.6, 4, "Y")
    lay_strap(guitar_point)
    guitarRig[1](
        guitarRig["carry"]((0.494, 0, 2.171)),
        guitar_point(fret, -0.366, -0.105),
    )
    return lean


# Strap path on the resting torso (actor space, before the torso moves):
# front of the left shoulder, over it, down the back past the folded hood,
# to the lower back on her right.
_NAGI = 2.512
STRAP_BODY = [
    (0.3, torso_y(0.3, -0.16) - 0.035, _NAGI - 0.16),
    (0.32, 0.0, _NAGI - 0.0),
    (0.27, torso_y(0.27, -0.16, True) + 0.035, _NAGI - 0.16),
    (-0.05, 0.53, _NAGI - 0.5),
    (-0.42, torso_y(-0.42, -0.95, True) + 0.04, _NAGI - 0.95),
]


def lay_strap(guitar_point):
    horn = guitar_point(-0.26, thin_y(0), 0.84)
    tail = guitar_point(-3.06, thin_y(0), 0)
    points = [horn] + [guitarRig["carry"](p) for p in STRAP_BODY] + [tail]
    middle = guitarRig["carry"]((0, 0, _NAGI - 0.66))
    for piece, a, b in zip(strap, points, points[1:]):
        along = b - a
        normal = (a + b) * 0.5 - middle
        width = along.cross(normal)
        aim(piece, (a + b) * 0.5, along, width)
        piece.scale = (0.13, 0.024, along.length + 0.03)


def play_drums(t, turn):
    dWink = 1 if 0.93 < t < 1.68 else -1
    dx, dz, roll, impact = drum_body(t)
    drumRig["sway"](dx, dz, roll)
    # The head nods on the same steady beat as the original loop.
    beat(t, turn, 0.113 + 0.07 * cos(pi * t) - 0.094 * impact, dWink)
    sway_cymbals(t)
    for side in [-1, 1]:
        grip, stick = stroke(t, side)
        grip = under_plates(t, side, grip, stick)
        drumRig[side](drumRig["carry"]((side * 0.483, 0, 2.602)), grip, grip + stick)


def move_stage(t, impact):
    for i, key in enumerate(keys):
        key.data.energy = 62 + 383 * max(0, cos(pi * t + i * pi)) ** 4
    wave = t * pi * 0.5
    for i, bar in enumerate(rack):
        bar.scale.z = 0.875 + 0.188 * cos(wave + 0.317 * i) + 0.073 * impact
    for ob, x, y, s in cheers:
        ob.location.z = 0.563 + 0.24 * cos(pi * t + s * 0.689) + 0.168 * s
        ob.rotation_euler = (
            0.048 + 0.296 * s,
            cos(x * 0.41 + pi * t * 0.5 + s * 0.5) * 0.601,
            0.16 * s,
        )
