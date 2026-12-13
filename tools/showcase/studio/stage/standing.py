"""The high five uses an open palm on the inside and an empty fist on the outside."""


def empty_hand(hand, a, drummer):
    if a == (1 if drummer else -1):
        ball((0, 0, 0.048), (0.068, 0.151, 0.196), skin, hand)
        for i, length in enumerate([0.137, 0.181, 0.199, 0.174]):
            py = (i - 1.5) * 0.065
            tip = (0.018 * a, py * 1.53, 0.182 + length)
            path(
                [(0, py, 0.144), (0.009 * a, py * 1.239, 0.18 + length * 0.53), tip],
                0.036,
                skin,
                hand,
                [1, 0.89, 0.78],
            )
            ball(tip, 0.029, skin, hand)
        path(
            [(0, -0.033, -0.009), (0, -0.149, 0.027), (0.017 * a, -0.224, 0.126)],
            0.051,
            skin,
            hand,
            [1, 0.94, 0.737],
        )
        ball((0.017 * a, -0.224, 0.126), 0.039, skin, hand)
    else:
        ball((0, 0, 0), (0.141, 0.145, 0.154), skin, hand)
        for i in range(4):
            ball(
                (-0.018 * a, -0.097, 0.05 - i * 0.038),
                (0.087, 0.049, 0.039),
                skin,
                hand,
            )
        ball((-0.103 * a, -0.069, 0.051), (0.073, 0.056, 0.089), skin, hand)
