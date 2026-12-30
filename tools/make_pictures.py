"""Draws the pictures of the shop's work as sharp vector drawings (img/*.svg). Run from the app's folder."""
from math import cos, sin, pi

ICE, INK, W = '#5ea9df', '#08101a', '#ffffff'


def grad(name, *stops, x2=0, y2=1):
    s = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    return f'<linearGradient id="{name}" x1="0" y1="0" x2="{x2}" y2="{y2}">{s}</linearGradient>'


def save(name, w, h, defs, body):
    open(f'img/{name}.svg', 'w', encoding='utf-8', newline='\n').write(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" font-family="system-ui,Arial,sans-serif"><defs>{defs}</defs>{body}</svg>\n')


def rect(x, y, w, h, r, fill, more=''):
    return f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="{r}" fill="{fill}" {more}/>'


def circle(x, y, r, fill, more=''):
    return f'<circle cx="{x:g}" cy="{y:g}" r="{r:g}" fill="{fill}" {more}/>'


def path(d, fill='none', more=''):
    return f'<path d="{d}" fill="{fill}" {more}/>'


def line(d, color, width, more=''):
    return path(d, 'none', f'stroke="{color}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round" {more}')


def at(r, deg, cx=0, cy=0):
    a = deg * pi / 180
    return cx + r * cos(a), cy + r * sin(a)


def flake(x, y, r, color, width):
    d = ''
    for k in range(6):
        a = k * 60 + 90
        ex, ey = at(r, a, x, y)
        mx, my = at(r * .58, a, x, y)
        d += f'M{x:.1f} {y:.1f}L{ex:.1f} {ey:.1f}'
        for s in (-48, 48):
            bx, by = at(r * .36, a + s, mx, my)
            d += f'M{mx:.1f} {my:.1f}L{bx:.1f} {by:.1f}'
    return line(d, color, width)


BOLT = 'M{0} {1}l-15 21h11l-5 18 17-23h-11l6-16z'
METAL = grad('metal', (0, '#f4f8fb'), (.35, '#c3ced8'), (.7, '#8796a5'), (1, '#5d6b79'))
DARK = grad('dark', (0, '#4a596b'), (.5, '#2b3747'), (1, '#18212d'))


def scanner():
    tiles = [('#ff7a6b', '#e24a3c'), ('#ffc55c', '#f0982a'), ('#5fdca0', '#28ad6c'), ('#6cc0f5', '#2f86cc'), ('#b79bff', '#7f5fe0'), ('#ff9fc2', '#e0608f')]
    defs = DARK + METAL + grad('glass', (0, '#17293d'), (1, '#0a1420'))
    b = line('M206 104c26 0 30 14 30 30s-8 26-26 26', '#18212d', 7)
    b += rect(4, 10, 204, 146, 22, '#18212d') + rect(8, 14, 196, 138, 19, 'url(#dark)')
    for x in (4, 176):
        for y in (10, 124):
            b += rect(x, y, 32, 32, 12, '#e0483a')
    b += rect(16, 22, 180, 122, 13, '#1b2532') + rect(26, 30, 160, 106, 7, 'url(#glass)')
    b += rect(34, 36, 40, 4, 2, '#7fa6c4') + circle(176, 38, 3, '#4fd695')
    for i, (a, c) in enumerate(tiles):
        x, y = 36 + (i % 3) * 49, 47 + (i // 3) * 43
        defs += grad(f't{i}', (0, a), (1, c))
        b += rect(x, y, 42, 36, 9, f'url(#t{i})')
        cx, cy = x + 21, y + 18
        b += [line(f'M{cx-9} {cy+6}v-7h4l3-4h7v4h4v7z', W, 2.6),
              line(f'M{cx-8} {cy+7}v-6M{cx} {cy+7}v-14M{cx+8} {cy+7}v-10', W, 3.4),
              line(f'M{cx-8} {cy}l6 6 10-12', W, 3.4),
              flake(cx, cy, 10, W, 2),
              path(f'M{cx+3} {cy-11}l-10 13h7l-3 9 10-13h-7z', W),
              path(f'M{cx} {cy-10}s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z', W)][i]
    b += path('M26 37a7 7 0 0 1 7-7h70l-46 106H33a7 7 0 0 1-7-7z', W, 'opacity=".05"')
    b += path('M176 144h40l-5 32h-30z', '#18212d') + path('M179 147h34l-4 26h-26z', 'url(#dark)')
    b += line('M188 155h16M189 162h14', ICE, 3)
    save('scanner', 240, 180, defs, b)


def compressor():
    defs = METAL + DARK + grad('side', (0, '#eef3f7'), (.25, '#d2dbe3'), (.6, '#93a1af'), (1, '#4f5c69')) + grad('blue', (0, '#8fcaf2'), (1, '#2f7fb8'))
    b = f'<ellipse cx="126" cy="164" rx="96" ry="8" fill="#000" opacity=".35"/>'
    b += path('M84 132h24l6 28H92zM170 132h22l2 26h-20z', 'url(#side)')
    b += circle(101, 153, 5, '#2b3747') + circle(183, 150, 5, '#2b3747')
    b += rect(110, 12, 30, 34, 5, 'url(#side)') + rect(154, 16, 28, 30, 5, 'url(#side)') + circle(125, 22, 6, '#2b3747') + circle(168, 26, 6, '#2b3747')
    b += path('M76 38h112a34 52 0 0 1 0 104H76z', 'url(#side)')
    for x in (112, 148, 180):
        b += path(f'M{x} 38a16 52 0 0 1 0 104h6a16 52 0 0 0 0-104z', '#4f5c69', 'opacity=".55"')
    b += rect(122, 74, 38, 26, 5, 'url(#blue)') + flake(141, 87, 9, W, 1.8)
    b += path('M58 24h22a26 66 0 0 1 0 132H58z', '#18212d')
    for x in (62, 70, 78):
        b += line(f'M{x} 25a26 65 0 0 1 0 130', '#5b6b7d', 2.4)
    b += '<ellipse cx="54" cy="90" rx="30" ry="66" fill="url(#dark)"/><ellipse cx="54" cy="90" rx="30" ry="66" fill="none" stroke="#7b8b9c" stroke-width="2.500"/>'
    b += '<ellipse cx="52" cy="90" rx="21" ry="48" fill="url(#metal)"/><ellipse cx="51" cy="90" rx="15" ry="35" fill="#2b3747"/><ellipse cx="51" cy="90" rx="8" ry="18" fill="url(#metal)"/>'
    for k in range(3):
        x, y = 51 + 11.5 * cos(k * 2.094 - 1.57), 90 + 27 * sin(k * 2.094 - 1.57)
        b += f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="2.600" ry="5" fill="#c3ced8"/>'
    save('compressor', 230, 176, defs, b)


def gas():
    defs = grad('tank', (0, '#3f9d86'), (.25, '#8fe0c6'), (.55, '#58bda0'), (1, '#21604f'), x2=1, y2=0) + METAL
    b = '<ellipse cx="70" cy="190" rx="52" ry="7" fill="#000" opacity=".35"/>'
    b += line('M34 56L22 14h24M106 56l12-42H94', '#3f9d86', 10) + line('M34 56L22 14h24M106 56l12-42H94', '#8fe0c6', 3)
    b += rect(60, 26, 20, 26, 3, 'url(#metal)') + rect(48, 14, 44, 13, 6, '#e0483a') + rect(78, 34, 16, 9, 3, 'url(#metal)')
    b += path('M14 82c0-24 22-36 56-36s56 12 56 36v84c0 16-20 24-56 24s-56-8-56-24z', 'url(#tank)')
    b += path('M14 98c28 10 84 10 112 0v54c-28 10-84 10-112 0z', '#f5fbff')
    b += path('M14 98c28 10 84 10 112 0v8c-28 10-84 10-112 0zM14 144c28 10 84 10 112 0v8c-28 10-84 10-112 0z', ICE)
    b += f'<text x="70" y="139" text-anchor="middle" font-size="25" font-weight="800" fill="{INK}">R134a</text>'
    b += path('M26 70c6-10 16-14 28-15-12 5-18 12-19 26z', W, 'opacity=".55"')
    save('gas', 140, 200, defs, b)


def battery(x, y, k, label):
    b = f'<g transform="translate({x} {y}) scale({k})">'
    b += rect(14, 4, 24, 16, 4, 'url(#lead)') + rect(112, 4, 24, 16, 4, 'url(#lead)')
    b += rect(12, 0, 28, 8, 4, '#e0483a') + rect(110, 0, 28, 8, 4, '#3f4e60')
    b += path('M8 18h134l8 18H0z', '#55667a') + rect(0, 34, 150, 14, 3, '#2f3c4d') + rect(4, 46, 142, 78, 6, 'url(#case)')
    for i in range(6):
        b += circle(28 + i * 19, 27, 5, '#2f3c4d')
    b += rect(14, 56, 122, 56, 6, f'url(#{label})') + path('M14 62a6 6 0 0 1 6-6h50L38 112H20a6 6 0 0 1-6-6z', W, 'opacity=".12"')
    b += path('M80 60l-21 27h14l-6 21 23-29H76z', W)
    b += line('M24 84h14M31 77v14M112 84h14', W, 4)
    return b + '</g>'


def batteries():
    defs = grad('case', (0, '#3a4859'), (1, '#141c27')) + grad('lead', (0, '#e6edf3'), (1, '#8493a2')) + grad('one', (0, '#7cc4f2'), (1, '#2673ae')) + grad('two', (0, '#4fd695'), (1, '#1c8a56'))
    b = '<ellipse cx="116" cy="172" rx="106" ry="8" fill="#000" opacity=".35"/>'
    save('batteries', 232, 182, defs, b + battery(78, 4, .98, 'two') + battery(4, 44, 1.02, 'one'))


def bulb(x, y, k, turn):
    b = f'<g transform="translate({x} {y}) rotate({turn}) scale({k})">'
    b += circle(0, -58, 46, 'url(#glow)')
    b += rect(-9, -92, 18, 66, 5, 'url(#metal)') + rect(-5, -84, 10, 34, 2, '#fff7cf')
    for i in range(4):
        b += rect(-4, -83 + i * 8.3, 8, 6.6, 1.5, '#ffd84a')
    b += rect(-26, -28, 52, 10, 4, 'url(#metal)') + rect(-19, -20, 38, 12, 3, '#2b3747') + rect(-22, -10, 44, 46, 6, 'url(#dark)')
    for i in range(5):
        b += rect(-24, -4 + i * 8, 48, 4, 2, '#8b9aaa')
    b += line('M0 36c0 18 14 14 14 30', '#18212d', 6) + line('M0 36c0 18 14 14 14 30', '#4a596b', 2)
    return b + '</g>'


def led():
    glow = '<radialGradient id="glow"><stop offset="0" stop-color="#eaf6ff" stop-opacity=".95"/><stop offset=".4" stop-color="#8fd0ff" stop-opacity=".45"/><stop offset="1" stop-color="#5ea9df" stop-opacity="0"/></radialGradient>'
    save('led', 190, 190, METAL + DARK + glow, bulb(62, 118, 1, -10) + bulb(130, 114, 1, 10))


def oil():
    defs = grad('jug', (0, '#6cb2ff'), (.35, '#2f73dd'), (1, '#143c8f'), x2=1, y2=.6) + grad('gold', (0, '#ffe08a'), (.5, '#f7b32b'), (1, '#c87908'))
    b = '<ellipse cx="76" cy="190" rx="66" ry="7" fill="#000" opacity=".35"/>'
    b += rect(20, 4, 38, 20, 5, '#18212d') + line('M27 8v12M35 8v12M43 8v12M51 8v12', '#4a596b', 2.4) + rect(24, 22, 30, 14, 2, '#143c8f')
    b += path('M22 34h36l16 10h44c14 0 22 9 22 22v112c0 8-5 12-12 12H24c-8 0-12-5-12-12V66c0-14 4-24 10-32zM88 62c-5 0-8 3-8 8v2l28 24c3 3 5 6 5 10v24c0 5 9 5 9 0V72c0-7-4-10-10-10z', 'url(#jug)', 'fill-rule="evenodd"')
    b += path('M20 72c0-14 4-22 9-28 2 8-1 90-1 134-6 0-8-3-8-8z', W, 'opacity=".28"')
    b += path('M26 88h44l32 26v54H26z', '#0c1522') + path('M26 88h44l6 5H26z', ICE)
    b += path('M50 98s13 15 13 24a13 13 0 0 1-26 0c0-9 13-24 13-24z', 'url(#gold)') + path('M44 121c0 5 3 7 6 8', 'none', 'stroke="#fff" stroke-width="2.500" stroke-linecap="round"')
    b += '<text x="64" y="158" text-anchor="middle" font-size="20" font-weight="800" fill="#fff">5W-30</text>'
    save('oil', 152, 200, defs, b)


def wiper():
    defs = grad('win', (0, '#2c5f86'), (1, '#0f2336')) + METAL + grad('clean', (0, '#9ad5f8'), (1, '#3f86b8'))
    b = path('M14 150C24 62 56 18 120 18s96 44 106 132c-60-16-152-16-212 0z', 'url(#win)', f'stroke="{ICE}" stroke-width="5" stroke-linejoin="round"')
    b += path('M112 138L48 66C72 36 100 27 128 27c30 0 52 14 68 36z', 'url(#clean)', 'opacity=".75"')
    for x, y, r in ((36, 118, 4), (50, 96, 3), (38, 84, 2.5), (62, 118, 3), (202, 92, 4), (212, 122, 3.4), (190, 116, 3), (176, 128, 2.5), (206, 74, 2.4)):
        b += path(f'M{x} {y-r*2.2}s{r*1.3} {r*1.7} {r*1.3} {r*2.6}a{r*1.3} {r*1.3} 0 0 1-{r*2.6} 0c0-{r} {r*1.3}-{r*2.6} {r*1.3}-{r*2.6}z', '#cfeaff')
    b += line('M112 144L158 92', '#18212d', 11) + line('M112 144L158 92', '#8796a5', 5)
    b += line('M112 128L200 58', '#0b121b', 11) + line('M112 126L200 56', '#5b6b7d', 4)
    b += circle(158, 91, 7, 'url(#metal)') + circle(112, 146, 13, '#18212d') + circle(112, 146, 8, 'url(#metal)')
    save('wiper', 240, 166, defs, b)


def radiator():
    defs = METAL + DARK + grad('core', (0, '#aebbc7'), (1, '#66747f'))
    b = '<ellipse cx="118" cy="172" rx="106" ry="7" fill="#000" opacity=".35"/>'
    b += rect(10, 14, 216, 150, 8, '#2b3747') + rect(28, 22, 180, 134, 2, 'url(#core)')
    b += line(''.join(f'M28 {y}h180' for y in range(30, 156, 8)), '#47545f', 2)
    b += line(''.join(f'M{x} 22v134' for x in range(34, 208, 6)), '#dfe7ee', .8, 'opacity=".5"')
    b += rect(8, 10, 22, 158, 7, 'url(#dark)') + rect(206, 10, 22, 158, 7, 'url(#dark)')
    b += rect(-2, 32, 14, 18, 4, 'url(#metal)') + rect(224, 126, 14, 18, 4, 'url(#metal)') + rect(52, 2, 26, 14, 4, '#e0483a')
    cx, cy = 122, 90
    b += circle(cx, cy, 68, '#18212d') + circle(cx, cy, 61, '#0c1522')
    for k in range(7):
        b += f'<path transform="translate({cx} {cy}) rotate({k*360/7:.1f})" d="M-6 -12C-16 -30 -14 -50 -2 -57C12 -56 20 -48 21 -40C10 -36 7 -24 8 -11z" fill="url(#metal)"/>'
    b += circle(cx, cy, 18, 'url(#dark)', f'stroke="{ICE}" stroke-width="3"') + flake(cx, cy, 9, W, 1.8)
    save('radiator', 236, 180, defs, b)


def cooling():
    air = grad('air', (0, '#e8f7ff'), (.35, '#7cc8f8'), (1, '#2f86cc'), x2=0, y2=1)
    defs = DARK + METAL + grad('panel', (0, '#263547'), (1, '#101a26')) + grad('slat', (0, '#7d8ea0'), (.3, '#3d4c5d'), (1, '#1a2431')) + air
    defs += '<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe6ff" stop-opacity=".9"/><stop offset="1" stop-color="#5ea9df" stop-opacity="0"/></linearGradient>'
    b = rect(0, 0, 400, 220, 22, '#0d1723') + path('M0 22A22 22 0 0 1 22 0h356a22 22 0 0 1 22 22v64C300 70 100 70 0 86z', 'url(#panel)')
    for x in (34, 208):
        b += path(f'M{x} 122L{x-26} 220h210L{x+158} 122z', 'url(#fade)', 'opacity=".42"')
        for i in range(4):
            sx = x + 22 + i * 38
            b += line(f'M{sx} 128c-10 20 10 32 0 52s6 22 0 32', '#d9f1ff', 3.4, 'opacity=".75"')
        b += rect(x - 6, 26, 170, 102, 20, 'url(#metal)') + rect(x - 1, 31, 160, 92, 16, '#070d15')
        for i in range(5):
            b += rect(x + 7, 38 + i * 16.5, 144, 11, 5, 'url(#slat)')
        b += rect(x + 70, 34, 18, 86, 8, 'url(#dark)') + rect(x + 74, 66, 10, 22, 4, ICE)
    for x, y, r in ((66, 160, 13), (150, 182, 10), (112, 198, 7), (252, 180, 11), (334, 158, 13), (300, 200, 7), (200, 168, 8)):
        b += flake(x, y, r, W, 2.2)
    save('cooling', 400, 220, defs, b)


def clips():
    defs = DARK + METAL + grad('blk', (0, '#5b6b7d'), (.45, '#2c3847'), (1, '#121a24'), x2=1, y2=0) + grad('wht', (0, '#ffffff'), (.6, '#dfe7ee'), (1, '#a9b8c5'), x2=1, y2=0)
    edge = 'stroke="#0a111a" stroke-width="2" stroke-linejoin="round"'
    # fir tree clip
    b = path('M44 58h14v86l-7 12-7-12z', 'url(#blk)', edge)
    for i in range(5):
        y = 72 + i * 15
        b += path(f'M44 {y}l-14-9v6l14 11zM58 {y}l14-9v6l-14 11z', 'url(#blk)', edge)
    b += path('M14 50q37-34 74 0v6q-37 10-74 0z', 'url(#blk)', edge)
    # push rivet with its pin
    b += path('M108 72h48v9h-48z', 'url(#blk)', edge) + path('M117 81h30l-5 58h-8v-40h-4v40h-8z', 'url(#blk)', edge)
    b += path('M126 34h12v38h-12z', 'url(#blk)', edge) + rect(116, 24, 32, 12, 5, 'url(#blk)', edge)
    # white door panel clip
    b += rect(176, 50, 56, 10, 5, 'url(#wht)', edge) + rect(196, 60, 16, 12, 1, 'url(#wht)', edge) + rect(184, 72, 40, 9, 4, 'url(#wht)', edge)
    b += path('M195 81h18l11 24-14 40h-12l-14-40z', 'url(#wht)', edge) + path('M204 92l9 14-9 27-9-27z', '#0d1723')
    save('clips', 240, 166, defs, b)


def cabin():
    defs = DARK + grad('fold', (0, '#ffffff'), (1, '#b9c9d6'), x2=1, y2=0) + grad('fold2', (0, '#8fa3b4'), (1, '#6d8192'), x2=1, y2=0) + grad('air', (0, '#d9f1ff'), (1, '#2f86cc'), x2=1, y2=0)
    b = path('M30 58L206 58L232 92L232 126L56 126L30 92z', '#18212d') + path('M30 58h176l26 34H56z', '#2b3747')
    n = 11
    for i in range(n):
        x = 39 + i * 15.2
        b += path(f'M{x:.1f} 63h8l19 24h-8z', 'url(#fold)') + path(f'M{x+8:.1f} 63h7.2l19 24h-7.2z', 'url(#fold2)')
    b += path('M56 92h176v34H56z', 'url(#dark)')
    for i in range(n):
        x = 63 + i * 15.2
        b += path(f'M{x:.1f} 120l5.500-22 5.500 22z', 'url(#fold)')
    b += path('M30 58l26 34v34L30 92z', '#101924')
    for x in (84, 126, 168):
        b += line(f'M{x} 12v28m-9-9l9 10 9-10', ICE, 6)
    b += flake(206, 26, 13, INK, 3)
    save('filter', 240, 140, defs, b)


def lamps():
    defs = DARK + grad('steel', (0, '#f4f8fb'), (.5, '#a9bac8'), (1, '#6d8192')) + grad('glass', (0, '#ffffff'), (1, '#bfe3fb')) + grad('beam', (0, '#fff3b0'), (1, '#fff3b000'), x2=1, y2=0)
    edge = f'stroke="{INK}" stroke-width="3" stroke-linejoin="round"'
    b = path('M128 58L236 14V126L128 82z', 'url(#beam)')
    for y in (54, 74):
        b += rect(8, y, 26, 9, 2, 'url(#steel)', edge)
    b += rect(28, 42, 34, 56, 6, 'url(#dark)', edge) + rect(60, 32, 12, 76, 4, 'url(#steel)', edge) + rect(72, 48, 18, 44, 3, 'url(#steel)', edge)
    b += path('M90 54h48q14 0 14 16t-14 16H90z', 'url(#glass)', edge) + path('M136 54q16 0 16 16t-16 16z', '#2b3747', edge)
    b += line('M92 62h12m-12 16h12', '#6d8192', 3) + line('M104 62v5l4 6 4-6 4 6 4-6 4 6v5h-20', '#f0a020', 3)
    save('lamps', 240, 140, defs, b)


def belts():
    defs = DARK + grad('steel', (0, '#f4f8fb'), (.5, '#a9bac8'), (1, '#6d8192'))
    edge = f'stroke="{INK}" stroke-width="3" stroke-linejoin="round"'
    b = ''
    loop = 'M62 22L186 14A30 30 0 0 1 204 68L150 112A26 26 0 0 1 118 114L38 100A40 40 0 0 1 62 22z'
    b += line(loop, INK, 17) + line(loop, '#2b3747', 11) + line(loop, '#6d8192', 1.6, 'transform="translate(0 0)"')
    for x, y, r in ((56, 62, 36), (190, 42, 24), (134, 96, 16)):
        b += circle(x, y, r, 'url(#steel)', edge) + circle(x, y, r * .62, 'url(#dark)', edge) + circle(x, y, r * .2, 'url(#steel)')
        for k in range(5):
            px, py = at(r * .42, k * 72 - 90, x, y)
            b += circle(px, py, r * .08, '#a9bac8')
    save('belts', 240, 134, defs, b)


for draw in (clips, lamps, belts, cabin, scanner, compressor, gas, batteries, led, oil, wiper, radiator, cooling):
    draw()
