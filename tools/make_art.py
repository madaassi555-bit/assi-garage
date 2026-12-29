"""Makes the logo, icons and pictures from the photo of the shop sign (not in the repository).
The photo is stretched sideways, so everything is made taller by STRETCH. Run from the app's folder."""
import cv2, numpy as np
from contourpy import contour_generator

SIGN, STRETCH, BACK = 'IMG-20261229-WA0034.jpg', 1.36, (8, 16, 26)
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


S = STRETCH
# Name: white word, blue word.
word_w, _ = region(655, 16, 1030, 78)
_, word_b = region(350, 28, 640, 76)
svg('name', (350, 17 * S, 678, 61 * S), [(word_w, '#fff'), (word_b, '#64a8dc')])
# Car with the cold air over it.
car_w, _ = region(1083, 38, 1322, 105)
_, car_b = region(1150, 14, 1345, 60)
svg('car', (1084, 15 * S, 260, 90 * S), [(car_w, '#fff'), (car_b, '#3d9ad7')])


def flake(cx, cy, r):
    """A snowflake as thin polygons."""
    out = []
    def bar(a, b, w):
        d = (b - a) / np.linalg.norm(b - a); n = np.array([-d[1], d[0]]) * w / 2
        out.append(np.array([a + n, b + n, b - n, a - n]))
    c = np.array([cx, cy], float)
    for i in range(6):
        t = np.pi / 2 + i * np.pi / 3
        d = np.array([np.cos(t), np.sin(t)])
        bar(c, c + d * r, r * .13)
        for s in (-1, 1):
            e = np.array([np.cos(t + s * .9), np.sin(t + s * .9)])
            bar(c + d * r * .55, c + d * r * .55 + e * r * .33, r * .11)
    return out


def icon(size, k):
    """Square icon: the car, and a snowflake under it. k = width of the car, 1 = whole icon."""
    up = 4
    im = np.full((size * up, size * up, 3), BACK[::-1], np.uint8)
    def draw(polys, color, joined):
        z = size * up
        mask = np.zeros((z, z), np.uint8)
        for p in polys:
            one = np.zeros_like(mask)
            cv2.fillPoly(one, [np.round(p * z).astype(np.int32)], 255)
            mask = cv2.bitwise_or(mask, one) if joined else cv2.bitwise_xor(mask, one)
        im[mask > 0] = color
    place = lambda polys: [((p - (1214, 60 * S)) * k / 260 + (.5, .42)) for p in polys]
    draw(place(car_w), (255, 255, 255), False)
    draw(place(car_b), (215, 154, 61), False)
    draw(flake(.5, .42 + .33 * k + .02, .13 * k), (220, 168, 100), True)
    return cv2.resize(im, (size, size), interpolation=cv2.INTER_AREA)


for s in (180, 192, 512):
    cv2.imwrite(f'icons/icon-{s}.png', icon(s, .84))

# The same drawing for Android, inside the middle 66 of 108.
k = 62 / 260
ax, ay = 54 - 1214 * k, 48 - 60 * S * k
simple = lambda polys: [cv2.approxPolyDP(p.astype(np.float32), .35, True)[:, 0] for p in polys]
paths = [('#ffffff', path(simple(car_w), ax, ay, k, 2)), ('#3d9ad7', path(simple(car_b), ax, ay, k, 2))]
flakes = ''.join(f'\n    <path android:fillColor="#64a8dc" android:pathData="{path([p], digits=2)}" />' for p in flake(54, 70, 8))
open('android/app/src/main/res/drawable/logo.xml', 'w').write(
    '<?xml version="1.0" encoding="utf-8"?>\n<!-- App icon, made by tools/make_art.py. -->\n'
    '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">'
    + ''.join(f'\n    <path android:fillColor="{c}" android:fillType="evenOdd" android:pathData="{d}" />' for c, d in paths)
    + flakes + '\n</vector>\n')
print('android paths', [len(d) for _, d in paths])

# Pictures of the shop's work.
sign[174:204, 814:840] = BACK[::-1]  # letters next to the wiper
def photo(name, x0, y0, x1, y1, up=4):
    c = sign[y0:y1, x0:x1]
    c = cv2.resize(c, None, fx=up, fy=up * STRETCH, interpolation=cv2.INTER_LANCZOS4)
    c = cv2.bilateralFilter(c, 7, 22, 5)
    c = cv2.addWeighted(c, 1.5, cv2.GaussianBlur(c, (0, 0), 3), -.5, 0)
    cv2.imwrite(f'img/{name}.jpg', c, [cv2.IMWRITE_JPEG_QUALITY, 86])


photo('cooling', 8, 10, 314, 118, 3)
photo('compressor', 12, 141, 130, 204)
photo('gas', 136, 141, 190, 204)
photo('batteries', 330, 143, 424, 212)
photo('led', 428, 148, 493, 203)
photo('oil', 616, 143, 681, 205)
photo('wiper', 690, 141, 836, 195)
photo('gauges', 924, 149, 1020, 201)
photo('radiator', 1039, 149, 1132, 202)
photo('scanner', 1149, 149, 1243, 201)
