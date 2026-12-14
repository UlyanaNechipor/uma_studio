#!/usr/bin/env python3
"""Compose the Kara Fox piano fine-art photo into the wooden frame mockup.

Warps a center-cropped piano image into the white-mat inner cutout with
perspective transform, then adds print-under-glass effects (inner shadow,
diagonal glare, lifted blacks, micro-grain).

Usage:
  python3 tools/compose-frame-piano.py \\
    --mockup path/to/mockup-frame.jpg \\
    --photo path/to/piano-girl.png \\
    --out path/to/shot-frame-piano.png \\
    [--preview path/to/shot-frame-piano-preview.jpg]
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image


# Inner mat cutout corners (pixel coords on 819×1024 mockup), TL→TR→BR→BL.
# Detected via white-mat hole contour + line-fit intersection; verified on crops.
DEFAULT_CORNERS = {
    "TL": (155.66, 340.41),
    "TR": (477.21, 235.96),
    "BR": (657.35, 621.53),
    "BL": (359.67, 750.75),
}


def ordered_corners(corners: dict[str, tuple[float, float]]) -> np.ndarray:
    return np.array(
        [corners["TL"], corners["TR"], corners["BR"], corners["BL"]],
        dtype=np.float32,
    )


def detect_corners(mock_bgr: np.ndarray) -> dict[str, tuple[float, float]]:
    """Detect inner mat cutout corners from the mockup (fallback / refine)."""
    h, w = mock_bgr.shape[:2]
    rgb = cv2.cvtColor(mock_bgr, cv2.COLOR_BGR2RGB).astype(np.float32)
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    chroma = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
    white = ((r > 200) & (g > 200) & (b > 200) & (chroma < 40)).astype(np.uint8) * 255
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    white = cv2.morphologyEx(white, cv2.MORPH_CLOSE, kernel, iterations=2)
    white = cv2.morphologyEx(white, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))

    roi = np.zeros((h, w), np.uint8)
    cv2.rectangle(roi, (120, 80), (780, 780), 255, -1)
    mat = cv2.bitwise_and(white, roi)

    num, labels, stats, _ = cv2.connectedComponentsWithStats(mat, 8)
    if num < 2:
        return dict(DEFAULT_CORNERS)
    largest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    ring = (labels == largest).astype(np.uint8) * 255

    contours, hierarchy = cv2.findContours(ring, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    if hierarchy is None:
        return dict(DEFAULT_CORNERS)
    hierarchy = hierarchy[0]
    holes = [
        (cv2.contourArea(c), c)
        for i, c in enumerate(contours)
        if hierarchy[i][3] >= 0
    ]
    if not holes:
        return dict(DEFAULT_CORNERS)
    hole = max(holes, key=lambda x: x[0])[1]
    peri = cv2.arcLength(hole, True)
    approx = None
    for eps in np.linspace(0.01, 0.1, 50):
        ap = cv2.approxPolyDP(hole, eps * peri, True)
        if len(ap) == 4:
            approx = ap
            break
    if approx is None:
        return dict(DEFAULT_CORNERS)

    quad = approx.reshape(4, 2).astype(np.float64)
    s = quad[:, 0] + quad[:, 1]
    d = quad[:, 0] - quad[:, 1]
    seed = {
        "TL": quad[int(np.argmin(s))],
        "TR": quad[int(np.argmax(d))],
        "BR": quad[int(np.argmax(s))],
        "BL": quad[int(np.argmin(d))],
    }

    pts = hole.reshape(-1, 2).astype(np.float64)
    neighbors = {
        "TL": ("TR", "BL"),
        "TR": ("TL", "BR"),
        "BR": ("TR", "BL"),
        "BL": ("TL", "BR"),
    }

    def fit_line(arr: np.ndarray) -> np.ndarray:
        A = np.column_stack([arr[:, 0], arr[:, 1], np.ones(len(arr))])
        _, _, vh = np.linalg.svd(A)
        return vh[-1]

    def refine(name: str) -> tuple[float, float]:
        sx, sy = seed[name]
        na, nb = neighbors[name]
        va = seed[na] - seed[name]
        vb = seed[nb] - seed[name]
        va = va / (np.linalg.norm(va) + 1e-9)
        vb = vb / (np.linalg.norm(vb) + 1e-9)
        dist = np.hypot(pts[:, 0] - sx, pts[:, 1] - sy)
        i0 = int(np.argmin(dist))
        n = len(pts)
        arm_a, arm_b = [], []
        for k in range(-80, 81):
            p = pts[(i0 + k) % n]
            dd = float(np.hypot(p[0] - sx, p[1] - sy))
            if dd < 5 or dd > 80:
                continue
            v = p - seed[name]
            v = v / (np.linalg.norm(v) + 1e-9)
            if float(np.dot(v, va)) > float(np.dot(v, vb)):
                arm_a.append(p)
            else:
                arm_b.append(p)
        if len(arm_a) < 10 or len(arm_b) < 10:
            return float(sx), float(sy)
        la, lb = fit_line(np.asarray(arm_a)), fit_line(np.asarray(arm_b))
        try:
            xy = np.linalg.solve(np.array([la[:2], lb[:2]]), -np.array([la[2], lb[2]]))
            return float(xy[0]), float(xy[1])
        except np.linalg.LinAlgError:
            return float(sx), float(sy)

    return {name: refine(name) for name in ("TL", "TR", "BR", "BL")}


def quad_aspect(dst: np.ndarray) -> float:
    """Average width / average height of a TL-TR-BR-BL quad."""
    tl, tr, br, bl = dst
    top = float(np.linalg.norm(tr - tl))
    bottom = float(np.linalg.norm(br - bl))
    left = float(np.linalg.norm(bl - tl))
    right = float(np.linalg.norm(br - tr))
    return ((top + bottom) / 2.0) / max((left + right) / 2.0, 1e-6)


def center_crop_to_aspect(img: np.ndarray, aspect: float) -> np.ndarray:
    """Center-crop so width/height == aspect (no stretch)."""
    h, w = img.shape[:2]
    cur = w / h
    if abs(cur - aspect) < 1e-4:
        return img
    if cur > aspect:
        new_w = int(round(h * aspect))
        x0 = (w - new_w) // 2
        return img[:, x0 : x0 + new_w]
    new_h = int(round(w / aspect))
    y0 = (h - new_h) // 2
    return img[y0 : y0 + new_h, :]


def lift_blacks(img: np.ndarray, lift: float = 0.06) -> np.ndarray:
    """Slightly lift black levels so deep shadows aren't a digital hole."""
    x = img.astype(np.float32) / 255.0
    x = lift + (1.0 - lift) * x
    return (np.clip(x, 0, 1) * 255.0).astype(np.float32)


def add_micro_grain(img: np.ndarray, strength: float = 4.5, seed: int = 42) -> np.ndarray:
    rng = np.random.default_rng(seed)
    grain = rng.normal(0.0, strength, img.shape[:2]).astype(np.float32)
    # Slight chroma noise to match photo sensor feel
    chroma = rng.normal(0.0, strength * 0.35, img.shape).astype(np.float32)
    out = img.astype(np.float32) + grain[:, :, None] + chroma
    return np.clip(out, 0, 255)


def inner_shadow_mask(mask: np.ndarray, corners: np.ndarray) -> np.ndarray:
    """Soft inner shadow, stronger on top + left (light from top-left)."""
    # Distance from outside (mat) into the window
    inv = (mask < 0.5).astype(np.uint8) * 255
    dist = cv2.distanceTransform(255 - inv, cv2.DIST_L2, 5).astype(np.float32)

    # Falloff: strong near edge, fades over ~18–28 px
    shadow = np.exp(-dist / 14.0)
    shadow = np.clip(shadow, 0, 1) * mask

    h, w = mask.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    # Local UV inside the quad: 0 at TL-TR/TL-BL, 1 at opposite
    # Approximate with barycentric-ish blend via distance to edges
    tl, tr, br, bl = corners

    def edge_side(p0, p1, x, y):
        # signed distance-ish to directed edge p0→p1 (positive inside for CCW)
        return (p1[0] - p0[0]) * (y - p0[1]) - (p1[1] - p0[1]) * (x - p0[0])

    # Weight by proximity to top edge (TL-TR) and left edge (TL-BL)
    def dist_to_segment(p0, p1, x, y):
        vx, vy = p1[0] - p0[0], p1[1] - p0[1]
        wx, wy = x - p0[0], y - p0[1]
        c1 = vx * wx + vy * wy
        c2 = vx * vx + vy * vy
        t = np.clip(c1 / (c2 + 1e-6), 0, 1)
        px = p0[0] + t * vx
        py = p0[1] + t * vy
        return np.hypot(x - px, y - py)

    d_top = dist_to_segment(tl, tr, xx, yy)
    d_left = dist_to_segment(tl, bl, xx, yy)
    d_bottom = dist_to_segment(bl, br, xx, yy)
    d_right = dist_to_segment(tr, br, xx, yy)

    top_w = np.exp(-d_top / 18.0)
    left_w = np.exp(-d_left / 18.0)
    bot_w = np.exp(-d_bottom / 22.0) * 0.45
    right_w = np.exp(-d_right / 22.0) * 0.40
    directional = np.clip(0.55 * top_w + 0.50 * left_w + bot_w + right_w, 0, 1)

    return np.clip(shadow * (0.35 + 0.65 * directional), 0, 1).astype(np.float32)


def glare_layer(shape: tuple[int, int], corners: np.ndarray) -> np.ndarray:
    """Soft diagonal glare / glass reflection, ~5–8% opacity."""
    h, w = shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    # Diagonal from upper-leftish to lower-right across the window
    cx = float(corners[:, 0].mean())
    cy = float(corners[:, 1].mean())
    # Axis along TR-ish direction
    axis = corners[1] - corners[0] + (corners[2] - corners[3])
    axis = axis / (np.linalg.norm(axis) + 1e-6)
    # Perpendicular for band
    perp = np.array([-axis[1], axis[0]], dtype=np.float32)

    dx = xx - cx
    dy = yy - cy
    along = dx * axis[0] + dy * axis[1]
    across = dx * perp[0] + dy * perp[1]

    # Broad soft band
    band = np.exp(-((across / (0.22 * max(h, w))) ** 2))
    # Mild lengthwise variation (brighter mid-upper)
    length = 0.55 + 0.45 * (0.5 + 0.5 * np.tanh(-along / (0.35 * max(h, w))))
    glare = band * length
    glare = glare / (glare.max() + 1e-6)
    return glare.astype(np.float32)


def feather_mask(poly: np.ndarray, shape: tuple[int, int], feather: float = 1.5) -> np.ndarray:
    h, w = shape
    mask = np.zeros((h, w), np.float32)
    cv2.fillConvexPoly(mask, np.round(poly).astype(np.int32), 1.0)
    if feather > 0:
        k = max(3, int(round(feather * 2)) * 2 + 1)
        mask = cv2.GaussianBlur(mask, (k, k), feather)
        # Keep interior solid
        core = np.zeros((h, w), np.float32)
        cv2.fillConvexPoly(core, np.round(poly).astype(np.int32), 1.0)
        dist = cv2.distanceTransform((core > 0.5).astype(np.uint8), cv2.DIST_L2, 5)
        solid = (dist > feather).astype(np.float32)
        mask = np.maximum(mask, solid * core)
        mask = np.clip(mask, 0, 1)
    return mask


def compose(
    mock_bgr: np.ndarray,
    photo_bgr: np.ndarray,
    corners: dict[str, tuple[float, float]],
) -> tuple[np.ndarray, dict]:
    h, w = mock_bgr.shape[:2]
    dst = ordered_corners(corners)
    aspect = quad_aspect(dst)

    photo = center_crop_to_aspect(photo_bgr, aspect)
    ph, pw = photo.shape[:2]
    src = np.array(
        [[0, 0], [pw - 1, 0], [pw - 1, ph - 1], [0, ph - 1]],
        dtype=np.float32,
    )

    M = cv2.getPerspectiveTransform(src, dst)
    warped = cv2.warpPerspective(
        photo,
        M,
        (w, h),
        flags=cv2.INTER_LANCZOS4,
        borderMode=cv2.BORDER_REPLICATE,
    ).astype(np.float32)

    # Print treatment before glass
    warped = lift_blacks(warped, lift=0.055)
    warped = add_micro_grain(warped, strength=4.2, seed=42)

    mask = feather_mask(dst, (h, w), feather=1.6)

    # Soft inner shadow (multiply darkening)
    shadow = inner_shadow_mask(mask, dst)
    shadow_strength = 0.28  # peak darkening
    warped = warped * (1.0 - shadow_strength * shadow[:, :, None])

    # Diagonal glass glare (screen-ish lift)
    glare = glare_layer((h, w), dst) * mask
    glare_opacity = 0.065
    glare_rgb = np.array([255.0, 252.0, 248.0], dtype=np.float32)
    warped = warped + glare_opacity * glare[:, :, None] * (glare_rgb - warped)

    warped = np.clip(warped, 0, 255)

    base = mock_bgr.astype(np.float32)
    alpha = mask[:, :, None]
    out = warped * alpha + base * (1.0 - alpha)
    out = np.clip(out, 0, 255).astype(np.uint8)

    meta = {
        "corners_px": {k: [round(v[0], 2), round(v[1], 2)] for k, v in corners.items()},
        "corners_norm": {
            k: [round(v[0] / w, 4), round(v[1] / h, 4)] for k, v in corners.items()
        },
        "mockup_size": [w, h],
        "photo_cropped_size": [pw, ph],
        "window_aspect_w_over_h": round(aspect, 4),
        "effects": {
            "black_lift": 0.055,
            "micro_grain_sigma": 4.2,
            "inner_shadow_peak": shadow_strength,
            "glare_opacity": glare_opacity,
            "mask_feather_px": 1.6,
            "interpolation": "INTER_LANCZOS4",
        },
    }
    return out, meta


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--mockup", type=Path, required=True)
    ap.add_argument("--photo", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--preview", type=Path, default=None)
    ap.add_argument("--detect", action="store_true", help="Re-detect corners from mockup")
    ap.add_argument("--meta", type=Path, default=None, help="Write JSON metadata")
    args = ap.parse_args()

    mock = cv2.imread(str(args.mockup), cv2.IMREAD_COLOR)
    photo = cv2.imread(str(args.photo), cv2.IMREAD_COLOR)
    if mock is None:
        print(f"failed to read mockup: {args.mockup}", file=sys.stderr)
        return 1
    if photo is None:
        print(f"failed to read photo: {args.photo}", file=sys.stderr)
        return 1

    corners = detect_corners(mock) if args.detect else dict(DEFAULT_CORNERS)
    # If detect drifts far from defaults, keep defaults (stable QA)
    if args.detect:
        drift = max(
            np.hypot(
                corners[k][0] - DEFAULT_CORNERS[k][0],
                corners[k][1] - DEFAULT_CORNERS[k][1],
            )
            for k in DEFAULT_CORNERS
        )
        if drift > 40:
            print(f"detect drift {drift:.1f}px — using DEFAULT_CORNERS", file=sys.stderr)
            corners = dict(DEFAULT_CORNERS)

    out_bgr, meta = compose(mock, photo, corners)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    # High-res PNG via Pillow for consistent RGB
    rgb = cv2.cvtColor(out_bgr, cv2.COLOR_BGR2RGB)
    Image.fromarray(rgb).save(args.out, format="PNG", optimize=True)
    print(f"wrote {args.out} ({rgb.shape[1]}x{rgb.shape[0]})")

    if args.preview:
        args.preview.parent.mkdir(parents=True, exist_ok=True)
        prev = Image.fromarray(rgb)
        prev.thumbnail((1200, 1200), Image.Resampling.LANCZOS)
        prev.convert("RGB").save(args.preview, format="JPEG", quality=92, optimize=True)
        print(f"wrote {args.preview} ({prev.size[0]}x{prev.size[1]})")

    print("corners_px:", json.dumps(meta["corners_px"]))
    print("corners_norm:", json.dumps(meta["corners_norm"]))
    if args.meta:
        args.meta.write_text(json.dumps(meta, indent=2) + "\n")
        print(f"wrote {args.meta}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
