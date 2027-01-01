#!/usr/bin/env python3
"""Лёгкие версии роликов.

Для каждого .mp4 в img/ кладётся рядом .webm (VP9): при том же качестве он весит
примерно вдвое меньше, браузер сам берёт тот формат, который понимает.
Ролики в мокапах телефона дополнительно уменьшаются по ширине: 780 px там избыточны —
на экране мокап не бывает шире 280 px, даже с запасом на retina хватает 560.

Запуск: python3 tools/video.py [--force]
"""
import json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FORCE = '--force' in sys.argv
# ширина, до которой ужимается ролик; остальные остаются как есть
# Исходники уже сжаты плотно: перекодирование их только утяжеляет, поэтому ширину не трогаем —
# выигрыш даёт VP9. Ролики, которых нет в кейсах, пропускаем целиком.
MAX_W = {}
SKIP = {'hero.mp4', 'hero-v.mp4', 'look.mp4', 'look-720.mp4'}

def run(cmd):
    subprocess.run(cmd, check=True)

def probe(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v',
        '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path],
        capture_output=True, text=True).stdout.strip().split(',')
    return int(out[0]), int(out[1])

def mb(p): return os.path.getsize(p) / 1048576

changed = []
for dirpath, _, files in os.walk(os.path.join(ROOT, 'img')):
    for f in sorted(files):
        if not f.endswith('.mp4') or f in SKIP:
            continue
        src = os.path.join(dirpath, f)
        w, h = probe(src)
        # 1. мокапы телефона: лишнее разрешение режется прямо в исходнике
        lim = MAX_W.get(f)
        if lim and w > lim:
            tmp = src + '.tmp.mp4'
            run(['ffmpeg', '-v', 'error', '-i', src, '-vf', f'scale={lim}:-2',
                 '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p',
                 '-movflags', '+faststart', '-an', tmp, '-y'])
            was = mb(src); os.replace(tmp, src); w, h = probe(src)
            changed.append(f'{f}: {was:.2f} → {mb(src):.2f} МБ, ширина {lim}')
        # 2. версия VP9 рядом
        webm = src[:-4] + '.webm'
        if FORCE or not os.path.exists(webm) or os.path.getmtime(webm) < os.path.getmtime(src):
            crf = '32' if w >= 1000 else '30'   # мелкие кадры мокапов держим чище
            run(['ffmpeg', '-v', 'error', '-i', src, '-c:v', 'libvpx-vp9', '-crf', crf,
                 '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2',
                 '-pix_fmt', 'yuv420p', '-an', webm, '-y'])
            if mb(webm) >= mb(src) * 0.95:      # выигрыша нет — лёгкая версия не нужна
                os.remove(webm)
                changed.append(f'{f}: VP9 не выигрывает, оставлен только mp4')
            else:
                changed.append(f'{os.path.basename(webm)}: {mb(src):.2f} → {mb(webm):.2f} МБ')

print('\n'.join(changed) if changed else 'все лёгкие версии на месте')
