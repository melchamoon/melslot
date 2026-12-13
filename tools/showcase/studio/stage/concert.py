"""The full concert uses six 4/4 bars and a separate finale for the band."""

build("moving")


def move(f):
    t = (f - 1) / 12.5
    impact = math.exp(-6 * (t % 1))
    # Guitar and forearms are driven in the same coordinate frame
    swing = smooth((t - 12.4) / 1.5) * (1 - smooth((t - 14.15) / 1.56)) + 0.78 * smooth(
        (t - 19.85) / 1.44
    ) * (1 - smooth((t - 22.1) / 1.7))
    play_guitar(t, swing, impact)
    gWink = 0 if 5.1 < t < 5.79 or 13.51 < t < 14.47 else 2 if 23.27 < t < 24 else -1
    riff(
        t,
        -0.154 - 0.31 * sin(0.61 * t) - 0.32 * math.exp(-(((t - 17) / 1.75) ** 2)),
        0.061 + 0.11 * swing,
        gWink,
    )
    play_drums(
        t, 0.135 + sin(0.87 * t) * 0.172 + 0.29 * math.exp(-(((t - 17) / 1.38) ** 2))
    )
    move_stage(t, impact)


def frameCamera(f):
    # Six 4/4 bars at 144 BPM. Cut on phrases and drift toward the next accent.
    t = ((f - 1) % 50) / 50
    shot = (f - 1) // 50
    if shot == 0:
        camera(
            (-3.684 + 2.89 * t, -3.714 - 0.94 * t, 4.264 + 0.16 * t),
            (-1.98, 0.391, 3.26 + 0.3 * t),
            -8 + 13 * t,
            35.6 + t * 2,
        )
    if shot == 1:
        if t < 0.5:
            camera(
                (0.51 + t * 3.2, -3.55, 1.358 + t * 1.35),
                (1.44 + 1.321 * t, -1.751, 1.168 + t * 0.685),
                11 - t * 36,
                35.25,
            )
        else:
            camera(
                (3.79 - (t - 0.5) * 4, -5.981, 3.84 - t * 0.92),
                (1.755, -1.326, 3.061),
                -6 + 12 * (t - 0.5),
                37.4,
            )
    if shot == 2:
        camera(
            (-4.128 + t * 4.48, -3.23 - t * 0.624, 6.93 - 0.931 * t),
            (-1.98, 0.331, 2.601),
            7 - 13.5 * t,
            34,
        )
    if shot == 3:
        camera(
            (0.13 + 3.52 * t, -7.948 - t * 1.02, 1.556 + 1.699 * t),
            (1.79, -1.36, 2.244 + 0.342 * t),
            -8 + 13 * t,
            31.73,
        )
    if shot == 4:
        camera(
            (5.25 * (1 - t) ** 1.7, -8.893 - 2 * t, 3.59 + 1.824 * math.sin(t * pi)),
            (0.29 - 0.37 * t, -0.34, 2.39),
            8 * (1 - t),
            36,
        )
    if shot == 5:
        camera(
            (0.13 * sin(t * pi), -11.61 - 3.28 * (1 - (1 - t) ** 3), 3.63 - 0.84 * t),
            (0, -0.353, 2.29),
            -3 * sin(t * pi),
            36.2 + 2.2 * t,
        )


sc.render.resolution_x = 1024
sc.render.resolution_y = 576
sc.cycles.samples = 25
mount_scene()
for frame in range(1, 301):
    sc.frame_current = frame
    move(frame)
    frameCamera(frame)
    capture_pose()
