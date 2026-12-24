"""Outlines and curves of the cabinet, 100 wide and 174 high with y downwards."""

import math

import numpy as np

W, H = 100.0, 174.0
# Distance of the camera. Parts in front of the glass look slightly larger.
CAMERA = 560.0


def front(x, y, z):
    """Where a point that stands out by z appears on the picture."""
    k = CAMERA / (CAMERA - z)
    return W / 2 + (x - W / 2) * k, H / 2 + (y - H / 2) * k


def mirror(points):
    return [(W - p[0], *p[1:]) for p in points]


def box(x, y, w, h, r=0.0, steps=10):
    """A rectangle with round corners."""
    r = min(r, w / 2, h / 2)
    if r <= 1e-6:
        return [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
    corners = (
        (x + r, y + r, 180),
        (x + w - r, y + r, 270),
        (x + w - r, y + h - r, 0),
        (x + r, y + h - r, 90),
    )
    return [
        (cx + r * math.cos(a), cy + r * math.sin(a))
        for cx, cy, start in corners
        for a in (math.radians(start + 90 * i / steps) for i in range(steps + 1))
    ]


def poly(points, r=0.0, steps=8):
    """A polygon with every corner rounded, by one radius or by one per corner."""
    n = len(points)
    radii = list(r) if isinstance(r, (tuple, list)) else [r] * n
    out = []
    for i, p in enumerate(points):
        a = np.subtract(points[i - 1], p).astype(float)
        b = np.subtract(points[(i + 1) % n], p).astype(float)
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        a, b = a / la, b / lb
        angle = math.acos(max(-1, min(1, float(a @ b))))
        d = min(radii[i] / math.tan(angle / 2), la * 0.49, lb * 0.49)
        start, end = np.add(p, a * d), np.add(p, b * d)
        for t in np.linspace(0, 1, steps + 1):
            q = (
                (1 - t) ** 2 * start
                + 2 * t * (1 - t) * np.array(p, float)
                + t * t * end
            )
            out.append((float(q[0]), float(q[1])))
    return out


def inset(points, d):
    """Move an outline inwards by d, or outwards when d is negative."""
    p = np.array(points, float)
    a, b = np.roll(p, 1, 0), np.roll(p, -1, 0)
    area = np.sum(p[:, 0] * b[:, 1] - b[:, 0] * p[:, 1])
    e1, e2 = p - a, b - p
    e1 /= np.linalg.norm(e1, axis=1)[:, None] + 1e-9
    e2 /= np.linalg.norm(e2, axis=1)[:, None] + 1e-9
    n1 = np.stack([-e1[:, 1], e1[:, 0]], -1)
    n = n1 + np.stack([-e2[:, 1], e2[:, 0]], -1)
    n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9
    k = np.maximum(0.5, np.sum(n * n1, 1))
    return [tuple(v) for v in p + (1 if area > 0 else -1) * n * (d / k)[:, None]]


def bezier(p0, p1, p2, p3, n=28):
    p = [np.array(q, float) for q in (p0, p1, p2, p3)]
    return [
        tuple(
            (1 - t) ** 3 * p[0]
            + 3 * (1 - t) ** 2 * t * p[1]
            + 3 * (1 - t) * t * t * p[2]
            + t**3 * p[3]
        )
        for t in np.linspace(0, 1, n)
    ]


def profile(points):
    """Turn a table of (y, x) into a smooth function x(y)."""
    ys, xs = zip(*points)
    fine = np.linspace(min(ys) - 6, max(ys) + 6, 600)
    kernel = np.exp(-(np.linspace(-2.5, 2.5, 41) ** 2))
    values = np.pad(np.interp(fine, ys, xs), 20, mode="edge")
    values = np.convolve(values, kernel / kernel.sum(), mode="valid")
    return lambda y: float(np.interp(y, fine, values))


def tangents(points):
    """Unit direction of a line on the picture, one per point."""
    d = np.gradient(np.array(points, float)[:, :2], axis=0)
    return d / (np.linalg.norm(d, axis=1)[:, None] + 1e-9)


def beside(points, offset, lift):
    """A line next to another. offset(t) is how far, lift(t) how much higher."""
    n = len(points) - 1
    return [
        (p[0] - e[1] * offset(i / n), p[1] + e[0] * offset(i / n), p[2] + lift(i / n))
        for i, (p, e) in enumerate(zip(points, tangents(points)))
    ]
