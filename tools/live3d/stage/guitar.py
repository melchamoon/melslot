def contour(shape, y, d, m, bev):
    path = bp.data.curves.new("Contour", "CURVE")
    path.dimensions = "2D"
    path.resolution_u = 12
    path.fill_mode = "BOTH"
    path.bevel_depth = bev
    path.bevel_resolution = 4
    path.extrude = d
    spline = path.splines.new("BEZIER")
    spline.bezier_points.add(len(shape) - 1)
    for pt, (x, z) in zip(spline.bezier_points, shape):
        pt.co = (x, z, 0)
        pt.handle_left_type = pt.handle_right_type = "AUTO"
    spline.use_cyclic_u = True
    ob = bp.data.objects.new("Body", path)
    parts.objects.link(ob)
    ob.location = (0, y, 0)
    ob.rotation_euler = front
    ob.data.materials.append(m)
    return ob


oblist = set(parts.objects)
# The guitar's own finishes, kept apart from the shared stage and outfit colours.
# The body is white to the back and sides; the pickguard is a glossier white.
guitarWhite = mat("Guitar white", (0.83, 0.83, 0.8), 0, 0.42)
guitarGuard = mat("Guitar guard", (0.92, 0.92, 0.89), 0, 0.1)
guitarCoil = mat("Guitar pickup", (0.88, 0.87, 0.82), 0, 0.36)
maple = mat("Guitar maple", (0.72, 0.43, 0.16), 0, 0.38)
ebony = mat("Rosewood", (0.065, 0.024, 0.012), 0.05, 0.4)
shape = [
    (-3, 0),
    (-2.92, 0.62),
    (-2.48, 0.99),
    (-1.96, 0.9),
    (-1.5, 0.72),
    (-0.89, 0.84),
    (-0.33, 0.86),
    (-0.18, 0.71),
    (-0.54, 0.57),
    (-0.68, 0.39),
    (-0.47, 0.21),
    (-0.2, 0.13),
    (-0.32, -0.17),
    (-0.65, -0.4),
    (-0.43, -0.55),
    (-0.36, -0.68),
    (-0.86, -0.78),
    (-1.53, -0.64),
    (-2.02, -0.91),
    (-2.66, -0.91),
]
contour(shape, 0, 0.12, guitarWhite, 0.065)
contour([(x * 0.985 - 0.027, y * 0.972) for x, y in shape], -0.185, 0.007, guitarWhite, 0.009)
contour([(x * 0.966 - 0.061, y * 0.946) for x, y in shape], -0.21, 0.012, guitarWhite, 0.016)
contour(
    [
        (-2.72, 0.07),
        (-2.34, 0.47),
        (-1.53, 0.35),
        (-0.84, 0.51),
        (-0.81, 0.14),
        (-0.65, -0.19),
        (-1.46, -0.37),
        (-1.85, -0.57),
        (-2.26, -0.11),
    ],
    -0.255,
    0.012,
    guitarGuard,
    0.014,
)
# Neck, fretboard and headstock
cube((0.88, -0.145, 0), (3.9, 0.17, 0.326), maple, 0.04)
cube((0.88, -0.248, 0), (3.95, 0.069, 0.315), ebony, 0.014)
contour(
    [
        (2.82, 0.14),
        (3.1, 0.205),
        (3.76, 0.275),
        (4.05, 0.19),
        (3.99, -0.09),
        (3.72, -0.024),
        (3.35, -0.08),
        (2.93, -0.15),
    ],
    -0.183,
    0.072,
    maple,
    0.028,
)
for i in range(6):
    x = 2.98 + 0.16 * i
    cylinder((x, -0.238, 0.093 + i * 0.01), 0.045, 0.18, steel, front)
    rod((x, -0.19, 0.17), (x, -0.19, 0.36 + i * 0.015), 0.016, steel)
    cube((x, -0.19, 0.329 + i * 0.017), (0.11, 0.052, 0.105), steel, 0.023)
for i in range(23):
    x = -1.04 + (2 ** (i / 22) - 1) * 3.88
    cube((x, -0.287, 0), (0.012, 0.016, 0.305), steel, 0.005)
    if i in (3, 5, 7, 9, 12, 15, 17, 19):
        cylinder((x - 0.064, -0.29, 0), 0.022, 0.006, guitarGuard, front, 0.002)
# Three slim single coils on the guard, the bridge one slanted, under the strings.
for x, slant in [(-1.24, 0), (-1.6, 0), (-1.95, 0.16)]:
    coil = cube((x, -0.3, 0), (0.105, 0.064, 0.43), guitarCoil, 0.03)
    coil.rotation_euler.y = slant
    for i in range(6):
        z = (i - 2.5) * 0.06
        cylinder(
            (x + z * sin(slant), -0.334, z * cos(slant)),
            0.011,
            0.006,
            steel,
            front,
            0.002,
            12,
        )
cube((-2.185, -0.30, 0), (0.214, 0.086, 0.475), steel, 0.018)
for j in range(6):
    z = (j - 2.5) * 0.060
    cube((-2.165, -0.35, z), (0.157, 0.036, 0.043), black, 0.006)
    rod((-2.24, -0.375, z), (2.83, -0.328, z * 0.77), 0.0045 - (j * 0.00044), steel)
    rod(
        (2.83, -0.328, z * 0.77),
        (3.78 - 0.16 * j, -0.321, 0.14 - j * 0.01),
        0.004,
        steel,
    )
for x, z in [(-2.02, -0.64), (-1.75, -0.48), (-1.52, -0.36)]:
    cylinder((x, -0.31, z), 0.075, 0.093, guitarCoil, front)
    cylinder((x, -0.36, z), 0.06, 0.02, guitarGuard, front)
root = bp.data.objects.new("Solo", None)
parts.objects.link(root)
for ob in set(parts.objects) - oblist - {root}:
    ob.parent = root
