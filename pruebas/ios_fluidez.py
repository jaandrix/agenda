"""Compara lo que tarda la app de iPhone con la última versión buena.

  python pruebas/ios_fluidez.py medidas-recorrido.txt [medidas.txt ...]            tabla y avisos
  python pruebas/ios_fluidez.py --guardar medidas-recorrido.txt [medidas.txt ...]  pone estas como referencia

Las medidas son las del recorrido (ios-capturas.yml), en el simulador: valen para comparar versiones, no como tiempo real.
El ordenador de GitHub cambia de una tanda a otra (el mismo arranque, 7,2 s un día y 2,7 otro): antes de comparar se
descuenta lo que ha variado todo en conjunto. Solo se ve lo que empeora más que lo demás, no si todo va a la vez a peor.
Un tirón suelto del simulador no es un aviso: tiene que empeorar la mitad y además 50 ms. Avisa, no falla: lo mira alguien.
"""
import json, pathlib, statistics, sys

BASE = pathlib.Path(__file__).with_name("ios-fluidez.json")
FACTOR, MARGEN = 1.5, 50


def leer(rutas):
    r = {}
    for ruta in rutas:
        for l in pathlib.Path(ruta).read_text(encoding="utf-8").splitlines():
            p = l.strip().split("|")
            if len(p) >= 5 and p[0] == "MEDIDA":
                r.setdefault(p[1], float(p[2]))
    return r


def empeora(antes, ahora):
    return ahora > antes * FACTOR and ahora - antes > MARGEN


def ritmo(base, ahora):
    """Cuánto más lento (o rápido) va hoy todo, la mediana de los cocientes."""
    c = [ahora[n] / base[n] for n in ahora if base.get(n, 0) >= 10 and ahora[n] > 0]
    return statistics.median(c) if len(c) >= 10 else 1.0


def main(args):
    guardar = "--guardar" in args
    ahora = leer([a for a in args if a != "--guardar"])
    if not ahora:
        print("sin medidas.")
        return 1
    if guardar:
        BASE.write_text(json.dumps(dict(sorted(ahora.items())), ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
        print(f"{len(ahora)} medidas de referencia guardadas.")
        return 0
    base = json.loads(BASE.read_text(encoding="utf-8")) if BASE.exists() else {}
    k = ritmo(base, ahora)
    print(f"el ordenador de hoy va a {k:.2f} veces el tiempo de la referencia; ya está descontado.\n")
    filas = sorted(((n, base[n] * k, v) for n, v in ahora.items() if n in base), key=lambda f: f[1] - f[2])
    peores = [f for f in filas if empeora(f[1], f[2])]
    print("| medida | referencia | ahora | |\n|---|---|---|---|")
    for n, a, v in filas:
        print(f"| {n} | {a:.0f} ms | {v:.0f} ms | {'peor' if empeora(a, v) else 'mejor' if empeora(v, a) else ''} |")
    for n, a, v in peores:
        print(f"::warning::más lento que la referencia: {n}, de {a:.0f} a {v:.0f} ms", file=sys.stderr)
    print(f"\n{len(peores)} de {len(filas)} medidas empeoran.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
