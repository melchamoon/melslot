def L(x, y, z, w, d, h, m, r=0.012):
    return cube((x, y, z), (w, d, h), m, r)


def clamp(t):
    return min(1, max(0, t))


def smooth(t):
    t = clamp(t)
    return t * t * (3 - 2 * t)


def swing(t):
    return 0.5 - 0.5 * cos(pi * clamp(t))


def pulse(t):
    return math.exp(-6.53 * (t % 1))


wall = mat("Ink", (0.044, 0.026, 0.113), 0.16, 0.44)
lilac = mat("Pearl", (0.65, 0.52, 0.965), 0.31, 0.237)
redPad = mat("Raspberry", (0.821, 0.01, 0.092), 0.1, 0.35, 1.07)
greenPad = mat("Lime", (0.13, 1, 0.39), 0.18, 0.29, 1.4)
aquaPad = mat("Sky", (0.013, 0.45, 1), 0.12, 0.17, 1.62)
lavender = mat("Lilac", (0.505, 0.129, 0.931), 0.19, 0.34, 1)
berry = mat("Spectral", (0.99, 0.12, 0.53), 0.16, 0.35, 1.6)
cake = mat("Prizes", (0.977, 0.762, 0.451), 0.12, 0.41)
warm = mat("Apricot", (0.918, 0.202, 0.077), 0.24, 0.39)
satin = mat("Ube", (0.17, 0.086, 0.31), 0.24, 0.32)
satin2 = mat("Velvet", (0.069, 0.022, 0.109), 0.31, 0.32)
cabBlue = mat("Cerulean", (0.003, 0.318, 0.743), 0.57, 0.27)
digit = mat("Display", (0.016, 0.015, 0.07), 0.38, 0.19, 0.34)
rubber = mat("Graphite", (0.03, 0.031, 0.041), 0, 0.72)
# Checkerboard floor lit by the ceiling fixtures.
for i in range(-7, 8):
    for j in range(-4, 9):
        L(
            i * 1.67,
            j * 1.67,
            -0.073,
            1.653,
            1.653,
            0.146,
            satin if (i + j) % 2 == 0 else satin2,
            0.025,
        )
L(0, 0, -0.326, 47, 56, 0.42, black)
L(0, 2, 8.14, 43, 38, 0.22, wall)
for i in range(-8, 9):
    L(i * 1.38, 2, 7.963, 0.061, 25, 0.159, violet)
    L(i * 1.38, 2, 7.873, 0.036, 25, 0.027, purple)
for j in range(-2, 6):
    for i in range(-3, 4):
        x = 3.51 * i
        y = 2.117 * j + 0.35
        L(x, y, 7.79, 2.49, 0.25, 0.19, black, 0.064)
        L(x, y, 7.682, 2.146, 0.113, 0.035, white if (i + j) % 3 else mint)
# Interior sign, side rails, toy machine and additional game rows.
L(0, 10, 3.914, 28, 0.53, 7.99, wall)
for h in [5.57, 5.73, 6.79, 6.91]:
    L(0, 9.701, h, 24, 0.08, 0.066, pink if h < 6 else mint)
for side in [-1, 1]:
    L(side * 10.82, 1.3, 3.93, 0.14, 29, 7.86, deep)
    for h in [5.47, 5.78, 6.42]:
        L(side * 10.692, 0.87, h, 0.093, 27, 0.068, orange if h < 5.5 else purple)
    for i in range(6):
        x = side * (1.021 + i * 2.145)
        L(x, 8.86, 0.754, 2.012, 1.193, 1.51, cabBlue if i % 2 else shell, 0.087)
        L(x, 8.73, 2.755, 2.001, 0.92, 2.681, black, 0.16)
        L(x, 8.229, 2.845, 1.69, 0.112, 1.901, violet, 0.05)
        L(x, 8.126, 3.032, 1.495, 0.07, 1.416, lavender if i % 2 else aquaPad)
        L(x, 8.12, 1.937, 1.893, 0.91, 0.251, steel, 0.03)
        for j in range(5):
            cylinder(
                (x + 0.232 * (j - 1), 7.839, 2.11),
                0.081,
                0.087,
                [mint, pink, orange][j % 3],
            )
        rod((x - 0.692, 7.84, 2.016), (x - 0.699, 7.796, 2.309), 0.021, steel)
        ball((x - 0.7, 7.791, 2.317), 0.106, redPad)
        L(x, 8.73, 4.21, 2.01, 1.106, 0.439, pearl, 0.043)
        L(x, 8.122, 4.245, 1.796, 0.102, 0.312, pink if i % 2 else mint)
        for j in range(3):
            star((x + (j - 1) * 0.391, 8.045, 4.24), 0.119, white)
        for h in [1.3, 1.42]:
            L(x, 8.217, h, 1.927, 0.069, 0.037, white if i % 2 else orange)
    for j in range(4):
        x = side * 7.87
        y = -4.17 + j * 3.17
        L(x, y, 2.296, 1.576, 3.014, 4.61, deep, 0.14)
        for z in [0.765, 4.469]:
            L(x - side * 0.745, y, z, 1.374, 2.971, 1.014, pearl, 0.132)
            for k in [1, -1]:
                L(
                    x - side * 1.452,
                    y,
                    z + k * 0.281,
                    0.057,
                    2.91,
                    0.083,
                    berry if j % 2 else mint,
                )
        for k in [-1, 1]:
            L(x - side * 1.429, y + k * 1.378, 2.47, 0.202, 0.171, 3.31, shell, 0.057)
            L(x - side * 1.54, y + k * 1.378, 2.554, 0.017, 0.073, 3.051, orange)
        for k in range(4):
            pos = (x - side * 1.118, y + (k - 1.53) * 0.591, 1.586 + (k % 2) * 0.244)
            flavor = [lemon, warm, cake, coat][(k + j) % 4]
            toy = group("Prize", pos)
            ball((0, 0, 0), (0.269, 0.303, 0.297), flavor, toy)
            for ear in [-1, 1]:
                ball((0, ear * 0.199, 0.219), 0.126, flavor, toy)
                ball((-side * 0.249, ear * 0.102, 0.04), 0.052, ink, toy)
            ball((-side * 0.29, 0, -0.061), 0.077, pearl, toy)
        rod((x - side * 0.994, y, 3.292), (x - side * 0.994, y, 4.21), 0.019, steel)
        cylinder((x - side * 0.994, y, 3.286), 0.189, 0.212, pearl)
        for k in [-1, 1]:
            path(
                [
                    (x - side * 0.994, y + k * 0.066, 3.197),
                    (x - side * 0.994, y + k * 0.267, 2.853),
                    (x - side * 0.994, y + k * 0.131, 2.711),
                ],
                0.021,
                steel,
            )
light((-0.47, -2.57, 5.261), (-1, 0, 2.47), 592, (1, 0.847, 0.81), 4.142)
light((3.311, -2.48, 4.1), (1.73, 0, 2.379), 207, (0.817, 0.868, 1), 2.88)
light((0, 4.85, 6.58), (0, 0, 2.17), 737, (0.846, 0.71, 1), 4.55)
light((-5.361, 2.667, 4.11), (-2, 0, 2.88), 736, (0.025, 0.652, 1), 2.46)
light((4.737, 1.573, 3.729), (1.611, -0.3, 2.16), 627, (0.91, 0.022, 0.35), 2.264)

before = set(parts.objects)


def twin(x, drum):
    color = cyan if drum else redPad
    inkColor = mint if drum else pink
    body = cabBlue if drum else shell
    y = -3.366
    L(x, y, 2.384, 4.073, 1.236, 4.759, body, 0.163)
    L(x, y + 0.26, 2.82, 3.791, 0.967, 4.04, lilac, 0.11)
    L(x, y + 0.275, 3.92, 3.736, 1.067, 3.391, black, 0.152)
    for side in [-1, 1]:
        for z in [0.224, 1.491, 2.38, 5.381]:
            L(x, y + 0.845, z, 3.715, 0.09, 0.027, color)
        L(x + side * 1.924, y + 0.441, 3.477, 0.29, 0.845, 4.606, pearl, 0.102)
        L(x + side * 1.922, y + 0.869, 3.521, 0.12, 0.053, 4.164, inkColor)
        for z in [1.203, 1.832]:
            px = x + side * 1.44
            cylinder((px, y + 0.81, z), 0.299, 0.181, black, front)
            ring((px, y + 0.916, z), 0.262, 0.021, inkColor, front)
            cylinder((px, y + 0.891, z), 0.138, 0.055, steel, front)
            cylinder((px, y + 0.917, z), 0.055, 0.049, black, front)
        ring((x + side * 1.67, y + 0.662, 5.923), 0.331, 0.046, steel, front)
        cylinder((x + side * 1.67, y + 0.688, 5.923), 0.27, 0.074, body, front)
        star((x + side * 1.67, y + 0.781, 5.923), 0.193, white)
    # join line and coin panel
    L(x, y + 0.741, 1.627, 1.97, 0.39, 0.736, black, 0.081)
    for i in [-1, 1]:
        L(x + i * 0.57, y + 0.94, 1.618, 0.284, 0.054, 0.41, steel)
        L(x + i * 0.57, y + 0.981, 1.667, 0.034, 0.027, 0.159, black)
    L(x, y + 0.98, 1.61, 0.557, 0.168, 0.38, body, 0.021)
    cylinder((x, y + 1.06, 1.61), 0.127, 0.101, greenPad, front)
    L(x, y + 0.943, 2.272, 3.352, 0.462, 0.189, black, 0.043)
    L(x, y + 1.183, 2.272, 3.02, 0.011, 0.078, inkColor)
    # Neon marquee over a wide bezel
    L(x, y + 0.31, 5.937, 3.835, 0.618, 0.815, body, 0.139)
    for sign in [-1, 1]:
        L(x, y + 0.624, 5.933 + sign * 0.335, 2.713, 0.043, 0.045, inkColor)
    L(x, y + 0.833, 3.913, 3.464, 0.104, 2.586, body, 0.053)
    L(x, y + 0.903, 3.909, 3.427, 0.057, 2.493, digit, 0.021)
