"""Imágenes de la ficha de Microsoft Store: icono de 300 x 300 y capturas PNG de 1366 x 768 o más.
No se suben al repo: py tienda/microsoft-imagenes.py CARPETA_DE_SALIDA (necesita Pillow)."""
import sys
from pathlib import Path
from PIL import Image

raiz, sale = Path(__file__).resolve().parent.parent, Path(sys.argv[1])
sale.mkdir(parents=True, exist_ok=True)
Image.open(raiz / 'icon-512.png').convert('RGBA').resize((300, 300), Image.LANCZOS).save(sale / 'icono-300.png')
for f in sorted((raiz / 'img/landing').glob('app-esc-*.webp')):
    im = Image.open(f).convert('RGB')
    assert im.width >= 1366 and im.height >= 768, f'{f.name} se queda pequeña'
    im.save(sale / f'{f.stem}.png')
# Las del móvil no llegan al mínimo de ancho: van juntas sobre el azul de la marca.
fondo, x = Image.new('RGB', (2160, 1350), '#14233A'), 80
for f in sorted((raiz / 'img/landing').glob('app-movil-*.webp')):
    im = Image.open(f).convert('RGB')
    im = im.resize((im.width * 1230 // im.height, 1230), Image.LANCZOS)
    fondo.paste(im, (x, 60))
    x += im.width + 146
fondo.save(sale / 'app-movil.png')
print(*(f'{p.name} {Image.open(p).size}' for p in sorted(sale.glob('*.png'))), sep='\n')
