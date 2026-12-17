"""Eight beats at 120 BPM. The three loop cameras share the same stage."""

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


def pan(part, t):
    wave = sin(pi * 0.25 * t)
    wave2 = cos(pi * 0.25 * t)
    if part == 0:
        camera(
            (-2.763 + wave * 1.331, -5.867 + 0.398 * wave2, 3.748 + 0.431 * wave),
            (-2.641, 0.296, 3.319 + 0.063 * wave),
            -2.863 + 3.912 * wave,
            29.853 + 1.18 * wave2,
        )
    if part == 1:
        camera(
            (2.04 + 1.716 * wave, -7.187 + 0.526 * wave2, 2.936 + 0.616 * wave),
            (1.418, -1.341, 2.877 + 0.127 * wave2),
            3.091 + 3.41 * wave,
            28.317 + 1.26 * wave2,
        )
    if part == 2:
        camera(
            (0.094 + 1.472 * wave, -12.389 + 1.051 * wave2, 3.517 + 0.659 * wave),
            (-0.245, -0.232, 2.901 + 0.085 * wave2),
            -3.17 * wave,
            35.143 + 0.786 * wave,
        )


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
