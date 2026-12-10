import re, sys, pathlib
LIMITES = {'Nombre': 30, 'Subtítulo de Apple': 30, 'Palabras clave de Apple': 100, 'Descripción corta de Google': 80,
           'Texto promocional de Apple': 170, 'Descripción larga': 4000}
t = pathlib.Path(__file__).with_name('textos.md').read_text(encoding='utf-8')
mal = 0
for titulo, limite in LIMITES.items():
    m = re.search(r'^## ' + re.escape(titulo) + r' \(\d+\)\n\n(.*?)(?=\n\n## |\n\nSi Apple|\Z)', t, re.S | re.M)
    texto = m.group(1).strip()
    n = len(texto)
    print(f'{titulo}: {n}/{limite}' + ('  DEMASIADO LARGO' if n > limite else ''))
    mal += n > limite
sys.exit(mal)
