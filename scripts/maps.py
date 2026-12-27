"""Prepara las texturas del mapa: las tiñe y las deja en assets/map. Necesita Pillow y numpy.
python3 scripts/maps.py assets/source/polyhaven assets/map"""
import sys
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1:]


def lum(c):
    return (c @ [.3, .59, .11])[..., None]


def tone(c, colour, keep, level, contrast=1.):
    """Tiñe hacia `colour` dejando `keep` del color de origen, con el brillo medio en `level`."""
    y = lum(c)
    y = (y / y.mean() - 1) * contrast + 1
    return (np.array(colour) / np.dot(colour, [.3, .59, .11]) * y * (1 - keep) + c / lum(c).mean() * keep) * level


def ochre(c):
    # Lo verde es pintura y pasa a ocre; el óxido se queda.
    green = np.clip((c[..., 1:2] - c[..., :1]) * 14, 0, 1)
    return tone(c, (.68, .54, .28), 0, .40, .9) * green + c * 1.25 * (1 - green)


LOOK = {
    'floor': ('concrete_floor_02', lambda c: tone(c, (.50, .50, .49), .2, .40, .55)),
    'wall': ('concrete_wall_007', lambda c: tone(c, (.55, .55, .53), .35, .52)),
    'sheet': ('corrugated_iron_02', lambda c: tone(c, (.44, .48, .50), .3, .42)),
    'plate': ('metal_plate', lambda c: tone(c, (.45, .47, .49), .22, .36, .8)),
    'paint': ('green_metal_rust', ochre),
    'container': ('container_side', lambda c: tone(c, (.34, .40, .43), 0, .33, 1.6)),
    'planks': ('weathered_planks', lambda c: tone(c, (.62, .47, .30), .3, .42)),
}
for name, (folder, paint) in LOOK.items():
    at = f'{SRC}/{folder}/{folder}'
    c = np.asarray(Image.open(f'{at}_diff_1k.jpg').convert('RGB')) / 255
    Image.fromarray((np.clip(paint(c), 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{name}_map.jpg', quality=84)
    Image.open(f'{at}_nor_gl_1k.jpg').convert('RGB').save(f'{OUT}/{name}_normal.jpg', quality=84)
    Image.open(f'{at}_arm_1k.jpg').convert('RGB').save(f'{OUT}/{name}_arm.jpg', quality=78)
