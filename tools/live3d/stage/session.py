"""Eight beats at 120 BPM. The three loop cameras share the same stage."""

from bisect import bisect_right

build("moving")


def move(t):
    impact = (0.5 + 0.5 * cos(t * pi * 2)) ** 2.45
    # Guitar and forearms are driven in the same coordinate frame
    swing = 0.94 * smooth((t - 2.7) / 1.1) * (1 - smooth((t - 4.4) / 1.5))
    lean = play_guitar(t, swing, impact)
    gWink = 0 if 3.33 < t < 4.11 else 2 if 7.21 < t < 7.517 else -1
    # The head keeps part of the chest's arch and settles after each strum.
    nod = 0.061 + 0.11 * swing - 0.045 * impact - 0.45 * lean + 0.02
    riff(t, -0.134 - 0.13 * sin(pi * 0.25 * t), nod, gWink)
    play_drums(t, 0.136 + sin(pi * 0.25 * t) * 0.181)
    move_stage(t, impact)


# Each loop camera circles its fixed target once per eight beats at a constant
# speed, on a small ellipse seen from the audience. The distance, the lens and
# the horizon stay fixed: base position, target, lens, half width, half height.
ORBITS = {
    0: ((-1.911, -5.875, 4.638), (-2.134, 0.502, 3.398), 30, 0.7, 0.35),
    1: ((2.415, -7.638, 3.033), (1.771, -1.587, 2.608), 28, 0.7, 0.35),
    2: ((0.207, -12.094, 3.875), (-0.125, -0.201, 2.309), 35, 1.4, 0.6),
}


def orbit(base, target, wide, tall, steps=720):
    """Sample the ellipse on a sphere about the target, with its arc lengths.

    The table ends on its first point, so the last beat flows into the first.
    """
    base, target = Vector(base), Vector(target)
    reach = (base - target).length
    ahead = (target - base).normalized()
    right = ahead.cross(Vector((0, 0, 1))).normalized()
    up = right.cross(ahead)
    points = []
    for i in range(steps + 1):
        a = 2 * pi * (i % steps) / steps - pi / 2
        point = base + right * (wide * cos(a)) + up * (tall * sin(a))
        points.append(target + (point - target).normalized() * reach)
    lengths = [0.0]
    for a, b in zip(points, points[1:]):
        lengths.append(lengths[-1] + (b - a).length)
    return points, lengths


PATHS = {part: orbit(base, target, wide, tall) for part, (base, target, _, wide, tall) in ORBITS.items()}


def pan(part, t):
    _, target, lens, _, _ = ORBITS[part]
    points, lengths = PATHS[part]
    # Equal arc lengths per frame, so the camera never slows at a turn.
    along = (t % 8) / 8 * lengths[-1]
    i = min(bisect_right(lengths, along) - 1, len(points) - 2)
    w = (along - lengths[i]) / (lengths[i + 1] - lengths[i])
    camera(points[i].lerp(points[i + 1], w), target, 0, lens)


build("look")
sc.render.resolution_x = 1024
sc.render.resolution_y = 576
sc.cycles.samples = 13
mount_scene()
for frame in range(1, 121):
    t = (frame - 1) / 15
    sc.frame_current = frame
    move(t)
    pan(camera_angle, t)
    capture_pose()
