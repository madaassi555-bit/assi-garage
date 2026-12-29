"""Makes the logo and icons from the photo of the shop sign (not in the repository).
The photo is stretched sideways: words are made taller by STRETCH, the car by CAR (its wheel must look round). Run from the app's folder."""
import cv2, numpy as np
from contourpy import contour_generator

SIGN, STRETCH, CAR, BACK = 'IMG-20261229-WA0034.jpg', 1.36, 1.8, (8, 16, 26)
sign = cv2.imread(SIGN)


def shapes(gray, off, tol):
    """Outlines of the bright parts, smooth and sharper than the pixels of the photo."""
    big = cv2.resize(gray.astype(np.float32), None, fx=4, fy=4, interpolation=cv2.INTER_CUBIC)
    big = np.pad(cv2.GaussianBlur(big, (0, 0), 1.3), 4)
    out = []
    for line in contour_generator(z=big).lines(.5):
        pts = (line - 4) / 4 + off
        pts[:, 1] *= STRETCH
        if abs(cv2.contourArea(pts.astype(np.float32))) > 3:
            out.append(cv2.approxPolyDP(pts.astype(np.float32), tol, True)[:, 0])
    return out


def region(x0, y0, x1, y1, tol=.18):
    c = sign[y0:y1, x0:x1].astype(np.float32)
    red, blue = c[..., 2], c[..., 0]
    white = np.clip((red - 100) / 155, 0, 1)
    sat = np.clip((blue - red) / 110, 0, 1)
    return shapes(np.where(sat > .55, 0, white), (x0, y0), tol), shapes(sat, (x0, y0), tol)


def path(polys, dx=0, dy=0, k=1, digits=1):
    f = lambda p: f'{round(float(p[0] * k + dx), digits):g},{round(float(p[1] * k + dy), digits):g}'
    return ''.join('M' + 'L'.join(f(p) for p in poly) + 'z' for poly in polys)


def svg(name, box, parts):
    x, y, w, h = box
    body = ''.join(f'<path fill="{c}" fill-rule="evenodd" d="{path(p, -x, -y)}"/>' for p, c in parts)
    open(f'img/{name}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:g} {h:g}">{body}</svg>')


def curve(points):
    """A clean outline through these points. A point written as [x, y] is a sharp corner, (x, y) is on a round line."""
    n, corners, out = len(points), [i for i, p in enumerate(points) if isinstance(p, list)], []
    pts = np.array([tuple(p) for p in points], float)
    for i, j in zip(corners, corners[1:] + [corners[0] + n]):
        q = pts[np.arange(i, j + 1) % n]
        if len(q) == 2:
            out.append(q[:1])
            continue
        t = np.r_[0, np.cumsum(np.sqrt(np.linalg.norm(np.diff(q, axis=0), axis=1)))]
        h, m = np.diff(t), len(q)  # natural cubic spline
        a, b = np.eye(m), np.zeros((m, 2))
        for k in range(1, m - 1):
            a[k, k - 1:k + 2] = h[k - 1], 2 * (h[k - 1] + h[k]), h[k]
            b[k] = 6 * ((q[k + 1] - q[k]) / h[k] - (q[k] - q[k - 1]) / h[k - 1])
        c = np.linalg.solve(a, b)
        for k in range(m - 1):
            u = np.linspace(0, h[k], 14)[:-1, None]
            out.append(q[k] + u * ((q[k + 1] - q[k]) / h[k] - h[k] * (2 * c[k] + c[k + 1]) / 6) + u ** 2 * c[k] / 2 + u ** 3 * (c[k + 1] - c[k]) / (6 * h[k]))
    return np.vstack(out)


# The car of the sign, drawn again by hand over the photo enlarged 4 times (x from 1070, y from 5, y times 1.36).
CAR_WHITE = [
    # hood, roof and tail, down the side to behind the wheel, wheel arch, bumper
    [[83, 351], (135, 316), (215, 287), [325, 273], (400, 240), (500, 211), (610, 200), (720, 203), (800, 213), (870, 234), (935, 265), [996, 297],
     (900, 312), (790, 341), (690, 391), [598, 455], (624, 420), (629, 390), (600, 365), (540, 360), (478, 369), (437, 402), (408, 452), (370, 485), (290, 499), (180, 494), [73, 475],
     (160, 481), (250, 480), (325, 467), (356, 441), [348, 430], (270, 424), (185, 412), [103, 393], (200, 407), (300, 408), (385, 389), (440, 360), (500, 346), (570, 344), [655, 344], [663, 380],
     (740, 341), (830, 313), [950, 291], (900, 257), (850, 235), [806, 228], (760, 261), [714, 296], (790, 290), [866, 281], [868, 292], (770, 309), (670, 320), (560, 314), (470, 320), (375, 349), [272, 377],
     (330, 343), (395, 317), [445, 301], (370, 289), (290, 292), (205, 311), (145, 338), [103, 373]],
    # windscreen, cut out
    [[365, 273], (430, 243), (515, 222), (610, 215), (690, 216), [775, 224], (722, 259), [664, 296], (590, 295), (480, 281)],
    # wheel, rim, light
    [[466, 380], (505, 372), (556, 389), (585, 440), (576, 492), (533, 526), [463, 531], (518, 516), (556, 484), (564, 443), (546, 403), (512, 383)],
    [[496, 411], (462, 424), (446, 455), [460, 497], (459, 455), (470, 430)],
    [[67, 369], [81, 380], (72, 402), [71, 425], (62, 400)],
]
CAR_BLUE = [
    [[338, 221], (440, 154), (560, 101), (680, 71), (800, 65), (920, 84), (1020, 130), (1075, 190), (1082, 238), [1062, 285], [1015, 267], (1013, 212), (978, 160), (910, 122), (810, 105), (710, 104), (590, 121), (460, 163)],
    [[357, 243], (450, 194), (560, 150), (665, 127), (775, 125), (880, 142), (955, 178), (989, 220), [989, 257], [946, 243], (923, 205), (868, 171), (785, 153), (690, 152), (580, 170), (465, 206)],
]

# The white word of the sign, drawn the same way over the photo enlarged 2.961 times (x from 650, y from 14, y times 1.36).
WORD = [
    [[1112, 35], [1112, 84], [1034, 84], (1005, 93), (988, 126), (1003, 157), [1034, 167], [1112, 167], [1112, 215], [768, 215], (728, 205), (700, 179), [690, 140], [690, 17], [750, 17], [750, 150], (755, 162), [768, 167],
     [932, 167], (925, 128), (939, 82), (975, 47), [1024, 35]],
    [[400, 73], [460, 73], [460, 113], (506, 77), (572, 61), (636, 77), (671, 122), (666, 172), (636, 204), [592, 215], [336, 215], (304, 203), (284, 176), [278, 146], [278, 125], [246, 125], [244, 150], (236, 182), (213, 206), [184, 215],
     [84, 215], (48, 203), (25, 168), (26, 122), (52, 87), [96, 75], [130, 75], [130, 124], [106, 124], (88, 130), (80, 146), (88, 162), [106, 167], [172, 167], (184, 162), [189, 148], (194, 119), (214, 88), [248, 75], [337, 75], [337, 150], (341, 162), [352, 167], [400, 167]],
    [[466, 167], (508, 129), (566, 111), (600, 119), (614, 140), (607, 158), [584, 167]],
    *[[[x - 14, 240], (x - 10, 230), (x, 226), (x + 10, 230), [x + 14, 240], (x + 10, 250), (x, 254), (x - 10, 250)] for x in (141, 171)],
]


S = STRETCH
# Name: white word, blue word.
word_w = [curve(p) / 2.961 + (650, 14 * S) for p in WORD]
_, word_b = region(350, 28, 640, 76)
svg('name', (350, 17 * S, 678, 61 * S), [(word_w, '#fff'), (word_b, '#64a8dc')])
drawn = lambda shapes: [curve(p) / 4 * (1, CAR / 1.36) for p in shapes]
car_w, car_b = drawn(CAR_WHITE), drawn(CAR_BLUE)
every = np.vstack(car_w + car_b)
(x0, y0), (x1, y1) = every.min(0), every.max(0)
svg('car', (x0 - 1, y0 - 1, round(x1 - x0 + 2, 1), round(y1 - y0 + 2, 1)), [(car_w, '#fff'), (car_b, '#3d9ad7')])

# The logo: the car, and the white word under it. Placed in a square of size 1, `wide` is the width of the car.
word = np.vstack(word_w)
(u0, v0), (u1, v1) = word.min(0), word.max(0)


def logo(wide):
    k, gap, part = wide / (x1 - x0), .055 * wide, .78 * wide  # the word is a bit narrower than the car
    q = part / (u1 - u0)
    high = (y1 - y0) * k + gap + (v1 - v0) * q
    top = .5 - high / 2
    car = lambda polys: [(p - (x0, y0)) * k + (.5 - wide / 2, top) for p in polys]
    name = [(p - (u0, v0)) * q + (.5 - part / 2, top + (y1 - y0) * k + gap) for p in word_w]
    return [(car(car_w), '#ffffff'), (car(car_b), '#3d9ad7'), (name, '#ffffff')]


def icon(size, wide):
    z = size * 4
    im = np.full((z, z, 3), BACK[::-1], np.uint8)
    for polys, color in logo(wide):
        mask = np.zeros((z, z), np.uint8)
        for p in polys:
            one = np.zeros_like(mask)
            cv2.fillPoly(one, [np.round(p * z).astype(np.int32)], 255)
            mask = cv2.bitwise_xor(mask, one)
        im[mask > 0] = [int(color[i:i + 2], 16) for i in (5, 3, 1)]
    return cv2.resize(im, (size, size), interpolation=cv2.INTER_AREA)


for s in (180, 192, 512):
    cv2.imwrite(f'icons/icon-{s}.png', icon(s, .86))

# The same logo for Android, inside the middle circle of 66 of 108.
simple = lambda polys: [cv2.approxPolyDP((p * 108).astype(np.float32), .03, True)[:, 0] for p in polys]
paths = [(c, path(simple(polys), digits=2)) for polys, c in logo(56 / 108)]
open('android/app/src/main/res/drawable/logo.xml', 'w').write(
    '<?xml version="1.0" encoding="utf-8"?>\n<!-- App icon, made by tools/make_art.py. -->\n'
    '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">'
    + ''.join(f'\n    <path android:fillColor="{c}" android:fillType="evenOdd" android:pathData="{d}" />' for c, d in paths)
    + '\n</vector>\n')
print('android paths', [len(d) for _, d in paths])
