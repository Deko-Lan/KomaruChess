#!/usr/bin/env python3
"""Draws the 12 «Коты Komaru» chess pieces as vector SVG (45x45) into public/pieces/lichess/komaru-cats/.

The white side is a cream cat, the black side a grey tabby like the KomaruChess logo cat.
Run: python scripts/generate-cat-pieces.py [--sheet path.svg]  (the sheet is a contact sheet for a visual check).
"""
import os
import sys

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'pieces', 'lichess', 'komaru-cats')

PALETTE = {
    'w': dict(fur='#F6F0E4', shade='#DCD2BE', line='#2E2A26', stripe='#C9BCA3', eye='#3E92C9', ear='#F4A9AE', nose='#E58A98', muzzle='#FFFFFF', base='#B9AE98', cloth='#E4DACB'),
    'b': dict(fur='#5B5C68', shade='#3E3F4A', line='#101015', stripe='#2B2C35', eye='#F0C74B', ear='#C98090', nose='#D77F8F', muzzle='#A7A8B6', base='#33343D', cloth='#46474F'),
}
GOLD, GOLD_DARK, GEM, GEM2 = '#F7C948', '#B8860B', '#E5395B', '#3BA7F0'
SW = 1.25


def head(c, cx, cy, r, ears=True, lashes=False, big_eyes=False):
    p = PALETTE[c]
    s = []
    if ears:
        for sign in (-1, 1):
            x0 = cx + sign * r * 0.95
            s.append(f'<path d="M{cx + sign * r * 0.25:.2f} {cy - r * 0.8:.2f} L{x0:.2f} {cy - r * 1.55:.2f} L{cx + sign * r * 1.05:.2f} {cy - r * 0.1:.2f} Z" fill="{p["fur"]}" stroke="{p["line"]}" stroke-width="{SW}" stroke-linejoin="round"/>')
            s.append(f'<path d="M{cx + sign * r * 0.45:.2f} {cy - r * 0.7:.2f} L{cx + sign * r * 0.88:.2f} {cy - r * 1.22:.2f} L{cx + sign * r * 0.92:.2f} {cy - r * 0.3:.2f} Z" fill="{p["ear"]}"/>')
    s.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{r * 1.1:.2f}" ry="{r:.2f}" fill="{p["fur"]}" stroke="{p["line"]}" stroke-width="{SW}"/>')
    for dx in (-0.35, 0, 0.35):
        s.append(f'<path d="M{cx + dx * r:.2f} {cy - r * 0.98:.2f} L{cx + dx * r * 0.9:.2f} {cy - r * 0.55:.2f}" stroke="{p["stripe"]}" stroke-width="1.1" stroke-linecap="round"/>')
    s.append(f'<ellipse cx="{cx}" cy="{cy + r * 0.38:.2f}" rx="{r * 0.55:.2f}" ry="{r * 0.4:.2f}" fill="{p["muzzle"]}" opacity=".9"/>')
    ey = cy - r * 0.05
    er = r * (0.3 if big_eyes else 0.23)
    for sign in (-1, 1):
        ex = cx + sign * r * 0.45
        s.append(f'<circle cx="{ex:.2f}" cy="{ey:.2f}" r="{er:.2f}" fill="{p["eye"]}" stroke="{p["line"]}" stroke-width=".7"/>')
        s.append(f'<ellipse cx="{ex:.2f}" cy="{ey:.2f}" rx="{er * 0.3:.2f}" ry="{er * 0.8:.2f}" fill="#111"/>')
        s.append(f'<circle cx="{ex - er * 0.25:.2f}" cy="{ey - er * 0.35:.2f}" r="{er * 0.22:.2f}" fill="#fff"/>')
        if lashes:
            s.append(f'<path d="M{ex + sign * er * 0.9:.2f} {ey - er * 0.2:.2f} l{sign * 1.6:.2f} -1.3 M{ex + sign * er * 0.7:.2f} {ey - er * 0.7:.2f} l{sign * 1.0:.2f} -1.5" stroke="{p["line"]}" stroke-width=".8" stroke-linecap="round"/>')
    ny = cy + r * 0.3
    s.append(f'<path d="M{cx - r * 0.12:.2f} {ny:.2f} h{r * 0.24:.2f} l-{r * 0.12:.2f} {r * 0.14:.2f} Z" fill="{p["nose"]}" stroke="{p["line"]}" stroke-width=".5"/>')
    s.append(f'<path d="M{cx:.2f} {ny + r * 0.14:.2f} v{r * 0.1:.2f} M{cx:.2f} {ny + r * 0.24:.2f} q-{r * 0.18:.2f} {r * 0.14:.2f} -{r * 0.32:.2f} {r * 0.02:.2f} M{cx:.2f} {ny + r * 0.24:.2f} q{r * 0.18:.2f} {r * 0.14:.2f} {r * 0.32:.2f} {r * 0.02:.2f}" fill="none" stroke="{p["line"]}" stroke-width=".7" stroke-linecap="round"/>')
    for sign in (-1, 1):
        for k, dy in enumerate((-0.05, 0.1)):
            s.append(f'<path d="M{cx + sign * r * 0.62:.2f} {ny + r * dy:.2f} l{sign * r * 0.75:.2f} {(k - 0.5) * r * 0.3:.2f}" stroke="{p["line"]}" stroke-width=".55" stroke-linecap="round" opacity=".75"/>')
    return ''.join(s)


def base(c):
    p = PALETTE[c]
    return (f'<ellipse cx="22.5" cy="38.8" rx="12.5" ry="3.1" fill="{p["base"]}" stroke="{p["line"]}" stroke-width="{SW}"/>'
            f'<ellipse cx="22.5" cy="37.9" rx="10.4" ry="1.9" fill="{p["shade"]}" opacity=".55"/>')


def body(c, cx=22.5, top=26, bottom=38, w=7.5):
    p = PALETTE[c]
    return (f'<path d="M{cx - w:.1f} {bottom} C{cx - w - 1.6:.1f} {top + 6} {cx - w + 1.5:.1f} {top} {cx} {top} C{cx + w - 1.5:.1f} {top} {cx + w + 1.6:.1f} {top + 6} {cx + w:.1f} {bottom} Z" '
            f'fill="{p["fur"]}" stroke="{p["line"]}" stroke-width="{SW}" stroke-linejoin="round"/>'
            f'<path d="M{cx - 3:.1f} {top + 3} l1.6 2.6 M{cx + 3:.1f} {top + 3} l-1.6 2.6 M{cx} {top + 3.5} v3" stroke="{p["stripe"]}" stroke-width="1" stroke-linecap="round"/>'
            f'<ellipse cx="{cx - 3.3}" cy="{bottom - 1.2}" rx="2.4" ry="1.3" fill="{p["muzzle"]}" stroke="{p["line"]}" stroke-width=".6"/>'
            f'<ellipse cx="{cx + 3.3}" cy="{bottom - 1.2}" rx="2.4" ry="1.3" fill="{p["muzzle"]}" stroke="{p["line"]}" stroke-width=".6"/>')


def tail(c):
    p = PALETTE[c]
    return f'<path d="M29.5 36 C37 36 39 28 36 24" fill="none" stroke="{p["line"]}" stroke-width="3.8" stroke-linecap="round"/><path d="M29.5 36 C37 36 39 28 36 24" fill="none" stroke="{p["fur"]}" stroke-width="2.4" stroke-linecap="round"/>'


def crown(cx, y, w):
    h = w * 0.62
    pts = f'M{cx - w:.1f} {y} L{cx - w:.1f} {y - h * 0.8:.1f} L{cx - w / 2:.1f} {y - h * 0.35:.1f} L{cx:.1f} {y - h:.1f} L{cx + w / 2:.1f} {y - h * 0.35:.1f} L{cx + w:.1f} {y - h * 0.8:.1f} L{cx + w:.1f} {y} Z'
    return (f'<path d="{pts}" fill="{GOLD}" stroke="{GOLD_DARK}" stroke-width="1.1" stroke-linejoin="round"/>'
            f'<circle cx="{cx - w:.1f}" cy="{y - h * 0.8:.1f}" r="1.1" fill="{GEM}"/><circle cx="{cx:.1f}" cy="{y - h:.1f}" r="1.2" fill="{GEM2}"/><circle cx="{cx + w:.1f}" cy="{y - h * 0.8:.1f}" r="1.1" fill="{GEM}"/>'
            f'<rect x="{cx - w:.1f}" y="{y - 1.6}" width="{2 * w:.1f}" height="1.6" fill="{GOLD_DARK}" opacity=".55"/>')


def piece_pawn(c):
    return base(c) + tail(c) + body(c, top=28, bottom=37.5, w=6.2) + head(c, 22.5, 22, 7.6, big_eyes=True)


def piece_rook(c):
    p = PALETTE[c]
    tower = (f'<path d="M12.5 38 L14 20 H31 L32.5 38 Z" fill="{p["cloth"]}" stroke="{p["line"]}" stroke-width="{SW}" stroke-linejoin="round"/>'
             f'<path d="M13.4 29 H31.6 M14 24 H31 M13.6 34 H31.4 M19 20 V24 M26 24 V29 M18 29 V34 M27 34 V38" stroke="{p["shade"]}" stroke-width=".9"/>'
             f'<path d="M13 20 V13.5 H17 V16.5 H20 V13.5 H25 V16.5 H28 V13.5 H32 V20 Z" fill="{p["cloth"]}" stroke="{p["line"]}" stroke-width="{SW}" stroke-linejoin="round"/>'
             f'<path d="M20.5 38 V32 a2 2 0 0 1 4 0 V38 Z" fill="{p["line"]}" opacity=".8"/>')
    return base(c) + tower + head(c, 22.5, 14.8, 6.6)


def piece_bishop(c):
    p = PALETTE[c]
    mitre = (f'<path d="M15.2 14.6 C15.6 8.5 19.5 4.5 22.5 2.2 C25.5 4.5 29.4 8.5 29.8 14.6 Q22.5 11.4 15.2 14.6 Z" fill="{GOLD}" stroke="{GOLD_DARK}" stroke-width="1.1" stroke-linejoin="round"/>'
             f'<path d="M22.5 5.2 v7 M19.6 8 h5.8" stroke="{GEM}" stroke-width="1.5" stroke-linecap="round"/><path d="M15.4 13.6 Q22.5 10.6 29.6 13.6" fill="none" stroke="{GOLD_DARK}" stroke-width="1.2"/>')
    robe = (f'<path d="M22.5 28 L19.5 38 H25.5 Z" fill="{GOLD}" opacity=".9"/>')
    return base(c) + tail(c) + body(c, top=27, bottom=37.5, w=7) + robe + head(c, 22.5, 20.5, 7.2) + mitre


def piece_queen(c):
    p = PALETTE[c]
    tiara = (f'<path d="M14.8 14.2 L16.2 8.2 L19.2 11.8 L22.5 6.2 L25.8 11.8 L28.8 8.2 L30.2 14.2 Q22.5 11.4 14.8 14.2 Z" fill="{GOLD}" stroke="{GOLD_DARK}" stroke-width="1.1" stroke-linejoin="round"/>'
             f'<circle cx="16.2" cy="7.6" r="1.1" fill="{GEM2}"/><circle cx="22.5" cy="5.5" r="1.3" fill="{GEM}"/><circle cx="28.8" cy="7.6" r="1.1" fill="{GEM2}"/>')
    necklace = f'<path d="M16.5 28.6 Q22.5 33.4 28.5 28.6" fill="none" stroke="{GOLD}" stroke-width="1.5"/><circle cx="22.5" cy="31.6" r="1.4" fill="{GEM}" stroke="{GOLD_DARK}" stroke-width=".5"/>'
    return base(c) + tail(c) + body(c, top=27, bottom=37.5, w=7.4) + head(c, 22.5, 20.4, 7.4, lashes=True) + tiara + necklace


def piece_king(c):
    p = PALETTE[c]
    cape = (f'<path d="M13.5 37.5 C11.5 31 14 27.5 17.5 26.5 L22.5 29.5 L27.5 26.5 C31 27.5 33.5 31 31.5 37.5 Z" fill="#C43A4B" stroke="{p["line"]}" stroke-width="{SW}" stroke-linejoin="round"/>'
            f'<path d="M17.5 26.5 L22.5 29.5 L27.5 26.5" fill="none" stroke="#FFF7E6" stroke-width="2.2" stroke-linejoin="round"/>')
    return base(c) + tail(c) + cape + head(c, 22.5, 20.2, 7.6) + crown(22.5, 13.6, 6.6) + f'<path d="M22.5 5.6 v-3.4 M20.9 3.7 h3.2" stroke="{GOLD}" stroke-width="1.5" stroke-linecap="round"/>'


def piece_knight(c):
    p = PALETTE[c]
    bodyp = (f'<path d="M11 38 C10.5 30 14 24.5 19 22 L30 20.5 C34.5 25 35.5 32 34.5 38 Z" fill="{p["fur"]}" stroke="{p["line"]}" stroke-width="{SW}" stroke-linejoin="round"/>'
             f'<path d="M20.5 26 l2 2.4 M24.5 25 l1.6 2.8 M28.5 24.6 l1.2 2.8" stroke="{p["stripe"]}" stroke-width="1" stroke-linecap="round"/>'
             f'<path d="M12.5 38 C12 33 14 29 17 26.5 L22 31 L26 38 Z" fill="#9AA4B4" stroke="{p["line"]}" stroke-width=".9" stroke-linejoin="round" opacity=".92"/>')
    plume = f'<path d="M26.5 9 C33 6 38.5 11 37.5 19 C34.5 14.5 31 13.5 27.5 14.2 Z" fill="#C43A4B" stroke="{p["line"]}" stroke-width="1" stroke-linejoin="round"/>'
    far_ear = f'<path d="M21.8 10.6 L25.5 3.6 L28 11.6 Z" fill="{p["shade"]}" stroke="{p["line"]}" stroke-width="{SW}" stroke-linejoin="round"/>'
    near_ear = f'<path d="M16.2 10.4 L19.2 2.6 L24.2 10.8 Z" fill="{p["fur"]}" stroke="{p["line"]}" stroke-width="{SW}" stroke-linejoin="round"/><path d="M18 9.8 L19.4 5.4 L22.2 10 Z" fill="{p["ear"]}"/>'
    headp = (f'<path d="M23 12 C28.5 12 30 17.5 27 22 L17 23 C13 22.4 8.6 21.2 7.6 18.6 C7.4 15.8 10 13.8 13 12.8 C16.5 11.4 19.6 12 23 12 Z" fill="{p["fur"]}" stroke="{p["line"]}" stroke-width="{SW}" stroke-linejoin="round"/>'
             f'<ellipse cx="11.2" cy="19.4" rx="4.1" ry="2.8" fill="{p["muzzle"]}" opacity=".92"/>'
             f'<path d="M6.9 17.6 h2.6 l-1.3 1.6 Z" fill="{p["nose"]}" stroke="{p["line"]}" stroke-width=".5"/>'
             f'<path d="M7.9 19 q1.8 2.6 4.4 1.8" fill="none" stroke="{p["line"]}" stroke-width=".7" stroke-linecap="round"/>'
             f'<path d="M14.2 14.4 q2.2 -1.5 4.4 0.2 q-2.2 1.9 -4.4 -0.2 Z" fill="{p["eye"]}" stroke="{p["line"]}" stroke-width=".8" stroke-linejoin="round"/>'
             f'<ellipse cx="16.4" cy="14.5" rx=".55" ry="1.2" fill="#111"/>'
             f'<path d="M12.6 14.2 q-2.4 -1 -3.6 -2.6" stroke="{p["stripe"]}" stroke-width="1.1" fill="none" stroke-linecap="round"/>'
             f'<path d="M9.6 19.4 l-6 -1.5 M9.7 20.4 l-6 0.8 M9.9 21 l-5 3" stroke="{p["line"]}" stroke-width=".55" stroke-linecap="round" opacity=".8"/>')
    return base(c) + tail(c) + bodyp + plume + far_ear + headp + near_ear


PIECES = {'K': piece_king, 'Q': piece_queen, 'R': piece_rook, 'B': piece_bishop, 'N': piece_knight, 'P': piece_pawn}


def svg_for(color, kind):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45" width="45" height="45">{PIECES[kind](color)}</svg>\n'


def main():
    os.makedirs(OUT, exist_ok=True)
    for color in 'wb':
        for kind in PIECES:
            with open(os.path.join(OUT, f'{color}{kind}.svg'), 'w', encoding='utf-8') as handle:
                handle.write(svg_for(color, kind))
    print('wrote 12 pieces to', os.path.normpath(OUT))
    if '--sheet' in sys.argv:
        target = sys.argv[sys.argv.index('--sheet') + 1]
        cells = []
        for row, color in enumerate('wb'):
            for col, kind in enumerate('KQRBNP'):
                bg = '#EEEED2' if (row + col) % 2 == 0 else '#779552'
                cells.append(f'<g transform="translate({col * 45} {row * 45})"><rect width="45" height="45" fill="{bg}"/>{PIECES[kind](color)}</g>')
        with open(target, 'w', encoding='utf-8') as handle:
            handle.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 270 90" width="1080" height="360">{"".join(cells)}</svg>')


if __name__ == '__main__':
    main()
