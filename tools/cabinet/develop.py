"""Turn the rendered layers into the images of the cabinet and of its lamps.

A lamp image holds two pictures. Its alpha is the shape of the light, through which
the game shows any colour. Its brightness is how far the core burns out to white."""

import numpy as np

# Part of the machine that each image shows, as x, y, width and height.
CROPS = {
    "body": (0, 0, 100, 174),
    "pillar": (0, 4, 30, 130),
    "plume": (0, 0, 50, 20),
    "rframe": (10, 62, 80, 42),
    "frame": (0, 128, 100, 46),
    "nav": (40, 96, 20, 12),
    "crest": (20, 0, 60, 22),
    "cap-red": (27.66, 117.5, 11, 11),
    "cap-blue": (44.5, 117.5, 11, 11),
    "ball": (6, 117.5, 11, 11),
    "seat": (11.83, 0.9, 11.5, 11.5),
}
# How bright each lamp is at its strongest.
POWER = {"nav": 1.4, "crest": 1.3}
# The colour with which a lamp is measured. Its red part is low, so any red in the
# result comes from light that is too strong for the screen.
PROBE = np.array([0x20, 0x90, 0xFF]) / 255
# How far a lamp fades towards the edges of its image, and the haze outside the
# machine towards the edges of the whole picture.
FADE = {"nav": 1.5, "pillar": 1.5, "plume": 1.5, "crest": 1.5}
WIDE = 4.0


def encode(color):
    return np.clip(color, 0, 1) ** (1 / 2.2)


def tone(color):
    """Bend strong light towards white instead of cutting it off."""
    peak = color.max(-1, keepdims=True)
    soft = 0.62 + 0.38 * (1 - np.exp(-(peak - 0.62) / 0.7))
    level = np.where(peak > 0.62, soft, peak)
    white = 0.9 * (1 - np.exp(-np.maximum(peak - 1.5, 0) * 0.2))
    return color / np.maximum(peak, 1e-5) * level * (1 - white) + level * white


def bloom(light):
    """The light and the haze that it leaves around itself."""
    h, w = light.shape
    spectrum = np.fft.rfft2(np.minimum(light, 5), (h * 2, w * 2))
    y, x = np.fft.fftfreq(h * 2)[:, None], np.fft.rfftfreq(w * 2)[None, :]
    haze = np.zeros_like(light)
    for share, size in ((0.12, 0.006), (0.09, 0.022), (0.08, 0.06)):
        blur = np.exp(-2 * (np.pi * w * size) ** 2 * (x**2 + y**2))
        haze += share * np.fft.irfft2(spectrum * blur, (h * 2, w * 2))[:h, :w]
    return light + np.maximum(haze, 0)


def shade(light):
    """How much of the studio's reflection remains beside a lit lamp."""
    return (1 - 0.72 * (1 - np.exp(-0.9 * light)))[..., None]


def smooth(ramp):
    return ramp**2 * (3 - 2 * ramp)


def border(shape):
    """1 inside the picture, falling to 0 at its edges."""
    y, x = (np.minimum(np.arange(n), np.arange(n)[::-1]) + 0.5 for n in shape)
    return smooth(np.clip(np.minimum(y[:, None], x) * 100 / shape[1] / WIDE, 0, 1))


def studio(layer):
    color = np.maximum(layer - 0.012, 0) * 1.04
    peak = color.max(-1, keepdims=True)
    soft = 0.6 + 0.4 * (1 - np.exp(-(peak - 0.6) / 0.55))
    return color * np.where(peak > 0.6, soft / np.maximum(peak, 1e-6), 1)


def crop(name, image):
    """Cut the part out. A lamp fades towards the edges inside the machine."""
    h, w = image.shape[:2]
    unit = w / 100
    x, y, width, height = CROPS[name]
    left, top = round(x * unit), round(y * unit)
    right, bottom = round((x + width) * unit), round((y + height) * unit)
    part = image[top:bottom, left:right].copy()
    if name in ("pillar", "plume", "rframe", "frame", "nav", "crest"):
        fade = FADE.get(name, WIDE) * unit
        for axis, start, end in ((1, left, w - right), (0, top, h - bottom)):
            n = part.shape[axis]
            at = np.arange(n) + 0.5
            ramp = np.ones(n)
            if start:
                ramp = np.minimum(ramp, at / fade)
            if end and not (name == "plume" and axis == 1):
                ramp = np.minimum(ramp, (n - at) / fade)
            ramp = smooth(ramp)
            part[..., 3] *= ramp[:, None] if axis == 0 else ramp
    return part


def lamp(light, base, dark, alpha):
    """The picture of one lamp, measured against the machine with its lamps off."""
    lit = encode(tone(light[..., None] * PROBE**2.2 + base * shade(light)))
    cover = (lit[..., 2] - dark[..., 2]) / np.maximum(1 - dark[..., 2], 0.06)
    cover = np.maximum(np.clip(cover, 0, 1), 1 - np.exp(-1.2 * light))
    # Outside the machine there is only the haze.
    cover = np.where(alpha > 0.002, cover, encode(light * 0.5) * border(alpha.shape))
    red = (lit[..., 0] - dark[..., 0] * (1 - cover)) / np.maximum(cover, 0.05)
    heat = np.clip(1 - PROBE[0] / np.maximum(red, 1e-3), 0, 0.97)
    heat *= np.clip(cover * 3 - 0.6, 0, 1)
    return np.dstack([heat, heat, heat, cover])


def solid(color, alpha):
    return np.dstack([color / np.maximum(alpha, 1e-3)[..., None], alpha])


def develop(variant, layers):
    """Yield the name and the pixels of each image of a variant."""
    base, alpha = studio(layers["studio"]), np.clip(layers["alpha"], 0, 1)
    if variant == "parts":
        for name, color in (("cap-red", "ff1030"), ("cap-blue", "0a7cff")):
            tint = (np.array(list(bytes.fromhex(color))) / 255) ** 2.2
            light = 0.42 * layers["stops"]
            part = light[..., None] * tint + base * shade(light)
            yield name, crop(name, solid(encode(tone(part)), alpha))
        for name in ("ball", "seat"):
            yield name, crop(name, solid(encode(tone(base)), alpha))
        return

    names = [n for n in layers if n in CROPS]
    glow = {n: bloom(layers[n]) for n in names}
    around = sum(light for n, light in glow.items() if n != "nav")
    picture = bloom(layers["panel"])[..., None] * base * 1.36
    rest = base * shade(around) + picture
    # A white glimmer of the screens on the frames around them.
    for name, tint in (("reel", (0.9, 0.9, 0.82)), ("lcd", (0.2, 0.24, 0.32))):
        light = layers[name]
        spill = np.minimum(light * (1 - np.clip((light - 0.45) / 0.45, 0, 1)), 0.6)
        rest = rest + spill[..., None] * np.array(tint)
    dark = encode(tone(rest))
    yield "body", solid(dark, alpha)
    # The lower half is the same on both machines.
    for name in names if variant == "menu" else ("pillar", "plume", "crest"):
        light = glow[name] * POWER.get(name, 2.4)
        yield name, crop(name, lamp(light, base, dark, alpha))
