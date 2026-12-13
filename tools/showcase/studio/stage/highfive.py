build("cast3d")
build("standing")
build("bodies")
build("room")
build("halo")
drummer, beat, stick = musician(-1.34, 0, 2.512, True, standing=True)
guitarist, riff, hand = musician(1.34, 0, 2.512, False, standing=True)
x1 = -2.145
x2 = 2.145
cyan = aquaPad
for x, drum in [(x1, True), (x2, False)]:
    twin(x, drum)
bank = group("Game Corner", (0, 1.232, 0))
for ob in list(set(parts.objects) - before - {bank}):
    if not ob.parent:
        ob.parent = bank
bank.rotation_euler.z = pi
# Gold ribbons and a fan of paper confetti tumble after contact.
random.seed(3137)
chips = []
for i in range(169):
    a = random.uniform(-0.9, 0.9)
    speed = random.uniform(2.01, 5.11)
    ob = cube(
        (0, 0, -5),
        (0.064, 0.129, 0.012),
        [orange, golden, lemon, mint, pink, berry, white][i % 7],
        0,
    )
    chips.append(
        (
            ob,
            random.uniform(0, 0.32),
            a,
            speed,
            random.uniform(-1.25, 1.51),
            random.uniform(1.76, 8.87),
            random.random() * 6.28,
        )
    )
key = light((0, -1.967, 3.251), (-0.225, 0.28, 2.837), 0, (1, 0.55, 0.12), 3.73)


def highfive(t):
    # Half-beat anticipation, palm contact at beat twelve and a small follow-through.
    lift = swing((t - 9.21) / 2.04)
    strike = swing((t - 11.12) / 0.88)
    release = swing((t - 12.29) / 2.59)
    celebrate = swing((t - 13.64) / 3.281)
    for i, (actor, pose, arms) in enumerate(
        ((drummer, beat, stick), (guitarist, riff, hand))
    ):
        a = 1 - i * 2
        lean = swing((t - 7.27) / 3.88)
        jump = max(0, 1 - ((t - 14.906) / 0.943) ** 2)
        actor.location = (
            a * (-1.341 + 0.12 * lean - 0.159 * celebrate),
            0,
            0.229 * jump,
        )
        gaze = (
            0.021
            + 0.54 * swing((t - (6.9 if i == 0 else 2.3)) / 1.23)
            - 0.57 * celebrate
        )
        pose(
            t * 0.5,
            a * gaze,
            0.046 + 0.131 * lift - 0.172 * strike,
            2
            if 11.36 < t < 16.589 or t > 20.5
            else 1
            if (5.07 < t < 5.936 if i else 7.51 < t < 7.89)
            else -1,
        )
        dest = Vector(
            (
                -a * (0.953 - 0.237 * lift - 0.651 * strike + 0.449 * release),
                -0.743 - 0.326 * lift - 0.264 * strike + 0.366 * release,
                1.612 + 1.148 * lift + 0.397 * strike + 0.209 * release,
            )
        )
        dest.x += a * 0.097 * sin(t * 2.81) * celebrate
        dest.z += 0.146 * cos(t * 2.81) * celebrate
        dest -= actor.location
        arms[a](
            (a * 0.475, 0, 2.152),
            dest,
            (
                0.215 * (1 - strike) + 0.075 * release,
                a * (0.51 * lift * (1 - strike) + 0.16 * celebrate),
                -a * (0.006 + 1.247 * celebrate),
            ),
        )
        other = Vector(
            (
                -a * (0.711 + 0.178 * celebrate),
                -0.433 - 0.146 * sin(t * 0.796),
                1.527 + 0.989 * celebrate + 0.069 * cos(t * pi * 0.5),
            )
        )
        arms[-a]((-a * 0.475, 0, 2.152), other, (0, 0, 0))
    for ob, delay, a, speed, depth, freq, phase in chips:
        sec = (t - 11.99) / 3 - delay
        ob.hide_render = sec < 0
        tau = max(sec, 0)
        k = (1 - math.exp(-0.987 * tau)) / 0.987
        ob.location = (
            a * (0.06 + speed * k * 1.49),
            -1.283 + depth * k + 0.1 * sin(tau * freq),
            3.271 + 1.243 * speed * k - 4.05 * (tau - k),
        )
        ob.rotation_euler = (
            phase + freq * tau,
            phase - freq * 1.437 * tau,
            a + freq * tau,
        )
    key.data.energy = 0 if t < 12 else 812 * math.exp(-3.951 * (t - 12))


def shot(t):
    if t < 7:
        u = (t - 4) / 3
        camera(
            (0.174 + 0.812 * u, -2.898 + 0.416 * u, 3.438),
            (0.966, -0.243, 3.353),
            2.673 - 4.149 * u,
            31.446,
        )
    elif t < 10:
        u = (t - 7) / 3
        camera(
            (0.032 - 0.464 * u, -3.046 + 0.18 * u, 3.647 - 0.561 * u),
            (-1.074, -0.282, 3.311),
            -4.631 + 8.009 * u,
            31.917,
        )
    elif t < 14:
        u = (t - 10) / 4
        camera(
            (-0.36 + 0.691 * u, -3.803 - 0.377 * u, 2.991 + 0.426 * u),
            (0, -0.909, 3.011 + 0.147 * u),
            3.127 - 5.16 * u,
            22.368,
        )
    else:
        u = (t - 14) / 10
        camera(
            (0.362 * (1 - u), -6.499 - 2.641 * swing(u), 3.598 - 0.658 * swing(u)),
            (0, 0.133, 2.999 - 0.426 * swing(u)),
            1.931 * (1 - u),
            36.673,
        )


sc.render.resolution_x = 1024
sc.render.resolution_y = 576
sc.cycles.samples = 18
mount_scene()
for frame in range(1, 201):
    t = (frame + 39) / 10
    sc.frame_current = frame
    highfive(t)
    shot(t)
    capture_pose()
