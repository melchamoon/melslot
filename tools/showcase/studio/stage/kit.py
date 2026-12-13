"""Build the full kit, including stands, lathed cymbals and LED shells."""


def drum(pos, r, d, rot, col, led):
    def sp(x, y, z):
        return Vector(pos) + Euler(rot).to_matrix() @ Vector((x, y, z))

    cylinder(pos, r, d, col, rot, 0.025, 80)
    for sign in [-1, 1]:
        z = sign * d / 2
        cylinder(sp(0, 0, z), r * 0.99, 0.036, head, rot, 0.005)
        ring(sp(0, 0, z), r, 0.036, steel, rot)
        ring(sp(0, 0, z * 0.89), r, 0.022, led, rot)
        ring(sp(0, 0, z * 1.05), r * 0.928, 0.008, steel, rot)
    for j in range(10):
        a = 2 * pi * j / 10
        x, y = cos(a) * (r + 0.016), sin(a) * (r + 0.016)
        rod(sp(x, y, -d / 2), sp(x, y, d / 2), 0.017, steel)
        cylinder(sp(x, y, 0), 0.035, d * 0.42, steel, rot, 0.01, 12)


def stand(x, y, z):
    cylinder((x, y, z * 0.5), 0.027, z, steel)
    cylinder((x, y, 0.34), 0.048, 0.68, steel)
    for h in [0.2, 0.58, z * 0.61, z - 0.1]:
        cylinder((x, y, h), 0.057, 0.073, black)
    for i in range(3):
        a = 2 * pi * i / 3
        tip = (x + cos(a) * 0.38, y + sin(a) * 0.38, 0.04)
        rod((x, y, 0.51), tip, 0.02, steel)
        rod((x, y, 0.15), ((tip[0] + x) * 0.5, (tip[1] + y) * 0.5, 0.28), 0.016, steel)
        cylinder(tip, 0.046, 0.076, head)


def cymbal(x, y, z, r, t, side):
    stand(x, y, z + 0.1)
    # Revolved bronze profile and a rolled lip.
    prof = [
        (0.012, 0.125),
        (0.07, 0.13),
        (0.13, 0.112),
        (0.18, 0.075),
        (0.22, 0.05),
        (0.45, 0.038),
        (0.8, 0.01),
        (0.99, 0),
        (1, -0.01),
        (0.99, -0.022),
        (0.8, -0.009),
        (0.45, 0.018),
        (0.22, 0.031),
        (0.13, 0.093),
        (0.07, 0.11),
        (0.012, 0.105),
    ]
    n = 96
    vs = [
        (r * u * cos(2 * pi * j / n), r * u * sin(2 * pi * j / n), v * r)
        for u, v in prof
        for j in range(n)
    ]
    fs = [
        (i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n)
        for i in range(len(prof) - 1)
        for j in range(n)
    ]
    data = bp.data.meshes.new("Crash")
    data.from_pydata(vs, [], fs)
    data.update()
    obj = bp.data.objects.new("Bronze", data)
    parts.objects.link(obj)
    obj.location = (x, y, z)
    finish(obj, gold, 0, True)
    for a in [0.24, 0.47, 0.48, 0.8, 0.82, 0.91, 0.93]:
        rr = ring((0, 0, r * (0.057 - 0.063 * a)), a * r, 0.0025, gold)
        rr.parent = obj
    for f in range(1, 97):
        k = max(0, f - (25 if side < 0 else 48))
        obj.rotation_euler = (0.075, t + 0.19 * sin(k * 1.21) * math.exp(-k * 0.118), 0)
        obj.keyframe_insert("rotation_euler", frame=f)
    cylinder((x, y, z + 0.14), 0.04, 0.055, head)
    cylinder((x, y, z + 0.18), 0.028, 0.03, steel)


drum((0, -0.35, 0.94), 0.88, 1.05, front, shell, pink)
for side in [-1, 1]:
    rod((side * 0.62, -0.74, 0.6), (side * 0.91, -0.95, 0.06), 0.025, steel)
    drum(
        (side * 0.515, -0.05, 2.11),
        0.46,
        0.59,
        (0.23, side * -0.17, side * 0.04),
        violet,
        mint,
    )
    rod((side * 0.51, -0.03, 1.85), (side * 0.32, -0.04, 1.3), 0.036, steel)
    drum((side * 1.44, 0.19, 1.32), 0.57, 0.82, (0.12, side * -0.1, 0), shell, pink)
    for x in [-0.4, 0.4]:
        rod(
            (side * 1.44 + x, 0.01, 1.11),
            (side * 1.44 + x * 1.28, -0.16, 0.032),
            0.021,
            steel,
        )
    cymbal(side * 1.56, 0.48, 2.72, 0.76, side * 0.23, side)
    cymbal(side * 2.21, 0.58, 2.11, 0.59, side * 0.19, side)

star((0, -0.91, 0.95), 0.61, orange)
star((0, -0.94, 0.95), 0.49, shell)
star((0, -0.96, 0.95), 0.30, white)
ring((0, -0.915, 0.94), 0.714, 0.015, orange, front)
drum((0.016, 0.56, 1.899), 0.432, 0.216, (0.051, 0, 0), steel, mint)
stand(0.016, 0.56, 1.765)
stand(-0.964, 0.759, 2.215)
for h in [2.174, 2.227]:
    cylinder((-0.964, 0.759, h), 0.36, 0.029, gold)
