"""Traduce los frenazos de la app de iPhone (FRENAZO|... de «copiar las medidas.» o del estudio) a nombres de funciones.

  python pruebas/ios_frenazos.py medidas.txt simbolos.txt

simbolos.txt es el de la misma compilación: artefacto «simbolos-dsym» de ios-nativa.yml (o el del estudio).
"""
import bisect, collections, re, sys

BASE = 0x100000000


def simbolos(ruta):
    d, n = [], []
    for l in open(ruta, encoding="utf-8", errors="replace"):
        m = re.match(r"([0-9a-f]{8,16}) [tT] (.+)", l)
        if m:
            d.append(int(m[1], 16) - BASE)
            n.append(m[2].strip())
    return d, n


# Lo que mete la propia prueba: leer la pantalla por accesibilidad para encontrar los botones. En el uso real no pasa.
DE_LA_PRUEBA = re.compile(r"XCT|AXRuntime|AccessibilityUtil|UIAccessibility`|libAccessibility|AXTransaction|accessibilityIncrementalSnapshot|_AX", re.I)


def corto(s):
    s = re.sub(r"BitacoraNative\.", "", s)
    s = re.sub(r"\(in _[0-9A-F]{32}\)| in _[0-9A-F]{32}", "", s)
    return s[:170]


def main(medidas, tabla):
    d, n = simbolos(tabla)

    def nombre(m):
        if not m.startswith("b+"):
            return m
        i = bisect.bisect_right(d, int(m[2:], 16)) - 1
        return "» " + corto(n[i]) if i >= 0 else m

    sitios = collections.OrderedDict()
    otras = []
    for l in open(medidas, encoding="utf-8"):
        p = l.rstrip("\n").split("|", 6)
        if p[0] == "REPINTE":
            otras.append(l.rstrip("\n"))
        if p[0] != "FRENAZO" or len(p) < 7:
            continue
        s = sitios.setdefault(p[1], {"veces": int(p[2]), "peor": float(p[3]), "ms": float(p[4]), "n": 0,
                                     "prueba": 0, "propias": collections.Counter(), "sistema": collections.Counter(), "hojas": collections.Counter(), "pilas": collections.Counter()})
        k = int(p[5])
        marcos = [nombre(m) for m in p[6].split(";")]
        s["n"] += k
        if any(DE_LA_PRUEBA.search(m) for m in marcos):
            s["prueba"] += k
            continue
        # Una función cuenta una vez por muestra aunque salga repetida en la pila.
        for m in dict.fromkeys(m for m in marcos if m.startswith("»")):
            s["propias"][m] += k
        for m in dict.fromkeys(m for m in marcos if not m.startswith("»") and "`?" not in m):
            s["sistema"][m[:150]] += k
        s["hojas"][marcos[0]] += k
        s["pilas"][" < ".join(marcos[:9])] += k
    for sitio, s in sorted(sitios.items(), key=lambda x: -x[1]["ms"]):
        t = max(s["n"] - s["prueba"], 1)
        print(f"\n## {sitio}: {s['veces']} frenazos, el peor de {s['peor']:.0f} ms, {s['ms']:.0f} ms en total ({s['n']} muestras, {s['prueba']} de la propia prueba)")
        for titulo, c, tope in (("de bitácora", s["propias"], 14), ("del sistema, con lo que llaman", s["sistema"], 45), ("en lo más hondo", s["hojas"], 6)):
            print(f"  {titulo}:")
            for m, k in c.most_common(tope):
                print(f"    {k * 100 // t:3d} %  {m}")
    if otras:
        print("\n## repintados")
        print("\n".join(otras))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main(*sys.argv[1:3])
