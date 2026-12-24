"""Shapes, colours and camera set-ups of the molten metal title pieces."""

# Capitals stand on a grid 100 units high, y downwards, with straight edges only.
# Stems are about 29 wide, corners are cut by about 15 and holes are even-odd.
# A blade grows from the outer edge of a title: "<" marks the first letter's
# lower left blade and ">" the last letter's upper right one.
LETTERS = {
    "7": "M-14 0H100L128 -14L98 26L60 100H20L59 28H31L27 32V46H-2Z",
    # The wide seven fills a reel symbol, which is twice as wide as it is high.
    "7=": "M-60 0H150L184 -14L146 38L106 100H16L80 40H12L4 46V66H-42Z",
    "W": "M-12 -14L6 0H36L48 58L61 20H83L96 58L108 0H138L156 -14L146 22L118 112H86L72 68"
    "L58 112H26L-2 22Z",
    "B": "M0 0H66L84 15V38L73 48L86 59V85L70 100H0Z"
    "M28 23V40H53L57 36V27L53 23ZM28 60V78H55L59 74V64L55 60Z",
    "B<": "M-2 0H66L84 15V38L73 48L86 59V85L70 100H-34L0 78Z"
    "M28 23V40H53L57 36V27L53 23ZM28 60V78H55L59 74V64L55 60Z",
    "G": "M16 0H92L82 25H34L29 30V70L34 76H57V62H42L50 41H86V84L70 100H16L0 85V15Z",
    "I": "M0 0H31V100H0Z",
    "K": "M0 0H29V37L58 0H94L58 45L95 100H60L38 66L29 77V100H0Z",
    "N": "M0 0H29L63 50V0H92V100H65L29 47V100H0Z",
    "O": "M16 0H72L88 15V85L72 100H16L0 85V15ZM34 24L29 29V71L34 76H54L59 71V29L54 24Z",
    "S<": "M16 0H90L80 25H34L29 29V34L34 38H70L86 53V85L70 100H-16L2 75H52L57 71V66L52 62"
    "H16L0 47V15Z",
    "S>": "M16 0H86L132 -20L96 25H34L29 29V34L34 38H70L86 53V85L70 100H-4L6 75H52L57 71V66"
    "L52 62H16L0 47V15Z",
    "U": "M0 0H29V70L34 76H54L59 70V0H88V85L72 100H16L0 85Z",
    "Y": "M-2 0H32L46 32L60 0H94L61 63V100H31V63Z",
}

# Metals are (colour, roughness). A flame colour applies from its noise level up.
# "heat" is added to the noise at the foot and at the head of the letters, so
# they burn bright below and stay deep above. "bloom" is (threshold, exponent,
# tint, strengths of the narrow and the wide blur).
FINISHES = {
    "red": {
        "room": "gold",
        "base": ("#4a0208", 0.35),
        "band": ("#ffb52e", 0.15),
        "lip": ("#ffcb48", 0.09),
        "flames": [
            (0.14, "#2a0004"),
            (0.33, "#a00010"),
            (0.45, "#ee1218"),
            (0.56, "#ff4d10"),
            (0.66, "#ffa01a"),
            (0.79, "#fff2a6"),
        ],
        "heat": (0.2, -0.2),
        "coat": 0.1,
        "bloom": (0.86, 1.4, (1, 0.55, 0.2), (0.3, 0.16)),
    },
    "gold": {
        "room": "gold",
        "base": ("#4a1600", 0.35),
        "band": ("#ffb52e", 0.15),
        "lip": ("#ffe6a4", 0.09),
        "flames": [
            (0.14, "#4a0f00"),
            (0.32, "#b23600"),
            (0.46, "#ff7a00"),
            (0.58, "#ffb818"),
            (0.7, "#ffe45e"),
            (0.84, "#fffbe0"),
        ],
        "heat": (0.13, -0.22),
        "coat": 0.12,
        "bloom": (0.86, 1.4, (1, 0.55, 0.2), (0.3, 0.16)),
    },
    "blue": {
        "room": "chrome",
        "base": ("#03103c", 0.35),
        "band": ("#5f8fd6", 0.16),
        "lip": ("#eaf6ff", 0.09),
        "flames": [
            (0.14, "#00104a"),
            (0.32, "#0036b4"),
            (0.45, "#0072f5"),
            (0.56, "#29b0ff"),
            (0.67, "#9be6ff"),
            (0.8, "#ffffff"),
        ],
        "heat": (0.1, -0.22),
        "coat": 0.12,
        "bloom": (0.9, 1.6, (0.45, 0.8, 1), (0.24, 0.12)),
    },
}

# "size" is the camera's view, "origin" the corner of the letter grid measured
# from its centre, and "scale" the length of a grid unit. "flare" makes the ends
# of a title taller than its middle. "window" is where the view sits on the
# LCD: left, top and width in percent of the LCD's width.
BIG_BONUS = {
    "size": (3000, 760),
    "origin": (-1170, -130),
    "scale": 3.05,
    "slant": 14,
    "flare": 0.34,
    "tilt": (-17, 0),
    "lens": 30,
    "flame": 0.85,
    "pixels": 1700,
    "window": (15.8, 35.4, 91.5),
}
SKY_BONUS = {**BIG_BONUS, "scale": 2.92, "window": (13.8, 36, 90.9)}
DOUBLE_BONUS = {
    **BIG_BONUS,
    "size": (1900, 640),
    "origin": (-650, -130),
    "scale": 3,
    "flare": 0.2,
    "tilt": (-15, 0),
    "pixels": 1200,
    "window": (14.3, 35.8, 66.9),
}
BIG_W = {
    "size": (1100, 960),
    "origin": (-375, -280),
    "scale": 4.9,
    "slant": 0,
    "flare": 0,
    "tilt": (-15, 0),
    "lens": 28,
    "flame": 0.7,
    "pixels": 760,
    "window": (34.6, 17.3, 32.9),
}
SEVEN = {
    "size": (900, 720),
    "origin": (-200, -230),
    "scale": 4.6,
    "slant": 14,
    "flare": 0,
    "tilt": (-14, 10),
    "lens": 26,
    "flame": 0.75,
    "pixels": 760,
    "window": (-4.3, 32, 31.4),
}

# The sevens on the reels are images of their own, so they have no window.
REEL_SEVEN = {
    "size": (1440, 700),
    "origin": (-260, -205),
    "scale": 4.5,
    "slant": 12,
    "flare": 0,
    "tilt": (-10, 0),
    "lens": 22,
    "flame": 0.55,
    "pixels": 1000,
}

# Output name: finish, set-up, and each letter with its x on the grid. Words that
# share a set-up also share its flare, perspective and flames, but land one by one.
PIECES = {
    "red-7": ("red", SEVEN, {0: "7"}),
    "red-big": ("red", BIG_BONUS, {0: "B<", 93: "I", 133: "G"}),
    "red-bonus": (
        "red",
        BIG_BONUS,
        {262: "B", 355: "O", 450: "N", 549: "U", 644: "S>"},
    ),
    "gold-w": ("gold", BIG_W, {0: "W"}),
    "gold-bonus": (
        "gold",
        DOUBLE_BONUS,
        {0: "B", 93: "O", 188: "N", 287: "U", 382: "S>"},
    ),
    "blue-7": ("blue", SEVEN, {0: "7"}),
    "blue-sky": ("blue", SKY_BONUS, {0: "S<", 93: "K", 194: "Y"}),
    "blue-bonus": (
        "blue",
        SKY_BONUS,
        {327: "B", 420: "O", 515: "N", 614: "U", 709: "S>"},
    ),
    "reel-red": ("red", REEL_SEVEN, {0: "7="}),
    "reel-blue": ("blue", REEL_SEVEN, {0: "7="}),
}
