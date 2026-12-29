"""Prepara el cielo de Valencia. Deja `day.jpg`, lo que se ve del horizonte hacia arriba, y `day.hdr`, la luz que da. Necesita Pillow y numpy.
python3 scripts/day.py assets/source/polyhaven/kloofendal_48d_partly_cloudy_puresky/kloofendal_48d_partly_cloudy_puresky_4k.hdr assets"""
import sys
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1:]
# Hacia dónde está el sol, igual que SUN en view/valencia/city.ts: x al este, z al sur.
SUN = (-.545, .743, .388)

raw = open(SRC, 'rb').read()
head = raw.index(b'\n\n') + 2
end = raw.index(b'\n', head)
_, high, _, wide = raw[head:end].split()
high, wide, at = int(high), int(wide), end + 1
rgbe = np.zeros((high, 4, wide), np.uint8)
for row in rgbe:
    at += 4
    for line in row:
        x = 0
        while x < wide:
            n = raw[at]
            if n > 128:
                line[x:x + n - 128] = raw[at + 1]
                x, at = x + n - 128, at + 2
            else:
                line[x:x + n] = np.frombuffer(raw, np.uint8, n, at + 1)
                x, at = x + n, at + 1 + n
rgbe = rgbe.transpose(0, 2, 1).astype(np.float32)
sky = rgbe[..., :3] * np.exp2(rgbe[..., 3:] - 136)

# Se gira para que el sol de la foto quede donde el del juego.
y = sky @ np.float32([.3, .59, .11])
sy, sx = np.unravel_index(np.argmax(y), y.shape)
print('sol a', round(90 - (sy + .5) / high * 180, 1), 'grados; el del juego, a', round(float(np.degrees(np.arcsin(SUN[1]))), 1))
angle = np.arctan2(SUN[2], SUN[0]) / (2 * np.pi)
seen = np.roll(sky, int(angle * wide) - sx, 1)[:high // 2]
mean = float(np.median(y[:high // 2]))
v = 1 - np.exp(-seen / mean * .42)
v = np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-6) ** (1 / 2.4) - .055)
Image.fromarray((np.clip(v, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/day.jpg', quality=78)

# La luz: sin el disco del sol, que ya es una luz aparte, y con el suelo de la plaza por debajo.
W, H = 128, 64
light = np.roll(np.minimum(sky / mean, 5), int((angle + .5) * wide) - sx, 1).reshape(H, high // H, W, wide // W, 3).mean((1, 3))
# Menos azul de la cuenta: las sombras de la plaza no son azules.
light = light * .5 + (light @ np.float32([.3, .59, .11]))[..., None] * .5
light[H // 2:] = np.float32([.62, .55, .46])
top = light.max(2)
e = np.ceil(np.log2(np.maximum(top, 1e-6)))
out = np.dstack([np.clip(light / np.exp2(e)[..., None] * 256, 0, 255), e + 128]).astype(np.uint8)
open(f'{OUT}/day.hdr', 'wb').write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n' % (H, W) + out.tobytes())
