import SwiftUI

// 3.17: todo tu dinero en mosaico (renderPatrimonioMovil): una barra con el reparto y, por grupo, una casilla por cuenta,
// dos por fila. Una cuenta sola en su grupo ocupa la fila entera.
struct MosaicoCuentas: View {
    let cuentas: [ModeloCuentas.Cuenta]
    let p: PatrimonioFin?
    let oculto: Bool
    let cuenta: (String) -> Void
    let inversion: (String) -> Void
    let nueva: () -> Void

    private struct Casilla: Identifiable {
        let id: String, nombre: String, valor: Double
        var detalle = "", baja = false
        var abrir: (() -> Void)?
    }
    private struct Grupo: Identifiable {
        let nombre: String, suma: Double, color: Color, casillas: [Casilla]
        var mas = false
        var id: String { nombre }
    }

    private var grupos: [Grupo] {
        var r = [Grupo(nombre: "líquido", suma: p?.liquido ?? cuentas.reduce(0) { $0 + $1.saldo }, color: ColorObjetivo.oro,
                       casillas: cuentas.map { c in Casilla(id: c.id, nombre: c.nombre, valor: c.saldo, abrir: { cuenta(c.id) }) })]
        guard let p else { return r }
        r.append(Grupo(nombre: "apartado", suma: p.apartado, color: ColorObjetivo.salvia,
                       casillas: p.ahorro.map { Casilla(id: "a" + $0.nombre, nombre: $0.nombre, valor: $0.valor) }))
        r.append(Grupo(nombre: "invertido", suma: p.dentro, color: Lienzo.naranja, casillas: p.inversiones.filter { !$0.fuera }.map(casilla), mas: true))
        r.append(Grupo(nombre: "fuera del patrimonio", suma: p.fuera, color: ColorObjetivo.lila, casillas: p.inversiones.filter(\.fuera).map(casilla)))
        return r
    }

    private func casilla(_ i: PatrimonioFin.Inversion) -> Casilla {
        Casilla(id: i.id, nombre: i.nombre, valor: i.valor, detalle: oculto ? "" : i.pct.map { ($0 > 0 ? "+" : "") + pctTexto($0, 1) } ?? "",
                baja: i.ganancia < 0, abrir: { inversion(i.id) })
    }

    var body: some View {
        let todos = grupos, trozos = todos.filter { $0.suma > 0 }, total = trozos.reduce(0) { $0 + $1.suma }
        VStack(alignment: .leading, spacing: Medida.xs) {
            if trozos.count > 1 {
                GeometryReader { g in
                    HStack(spacing: 3) {
                        ForEach(trozos) { t in
                            RoundedRectangle(cornerRadius: 3).fill(t.color)
                                .frame(width: max(4, (g.size.width - CGFloat(trozos.count - 1) * 3) * t.suma / total))
                        }
                    }
                }
                .frame(height: 8)
                .padding(.bottom, Medida.xxs)
                .accessibilityHidden(true)
            }
            ForEach(todos.filter { !$0.casillas.isEmpty }) { g in
                HStack(alignment: .firstTextBaseline) {
                    TituloSuave(texto: g.nombre + ".")
                    Spacer(minLength: Medida.xs)
                    if g.casillas.count > 1 {
                        Text(CifraFin.texto(g.suma, oculto: oculto)).font(Letra.cuerpo).monospacedDigit().foregroundStyle(Lienzo.tintaSecundaria).padding(.trailing, Medida.xxs)
                    }
                }
                .padding(.top, Medida.xs)
                if g.casillas.count == 1 {
                    boton(g.casillas[0], g.color, sola: true)
                } else {
                    LazyVGrid(columns: [GridItem(.flexible(), spacing: Medida.xs), GridItem(.flexible(), spacing: Medida.xs)], spacing: Medida.xs) {
                        ForEach(g.casillas) { boton($0, g.color, sola: false) }
                        if g.mas, g.casillas.count % 2 == 1 {
                            Button(action: nueva) {
                                Text("+ cuenta.").font(Letra.cuerpoFuerte).foregroundStyle(Lienzo.tintaSecundaria)
                                    .frame(maxWidth: .infinity, minHeight: 68)
                                    .background(Lienzo.sutil, in: RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous))
                            }
                            .buttonStyle(.pulsable(0.97))
                            .accessibilityLabel("nueva cuenta de inversión")
                        }
                    }
                }
            }
            if p != nil {
                Button("+ cuenta de inversión.", action: nueva)
                    .font(Letra.pieFuerte).foregroundStyle(Lienzo.tintaSecundaria)
                    .frame(maxWidth: .infinity, minHeight: Medida.toque)
                    .contentShape(Rectangle())
                    .buttonStyle(.pulsable(0.97))
            }
        }
        .padding(.top, Medida.m)
    }

    @ViewBuilder private func boton(_ c: Casilla, _ color: Color, sola: Bool) -> some View {
        if let abrir = c.abrir {
            Button(action: abrir) { dibujo(c, color, sola: sola) }.buttonStyle(.pulsable(0.97)).accessibilityHint("abre la cuenta")
        } else {
            dibujo(c, color, sola: sola)
        }
    }

    private func dibujo(_ c: Casilla, _ color: Color, sola: Bool) -> some View {
        let nombre = HStack(spacing: 7) {
            Puntito(color: color, tamano: 8)
            Text(c.nombre).font(Letra.detalle).foregroundStyle(Lienzo.tintaSecundaria).lineLimit(1)
        }
        let cifra = HStack(alignment: .firstTextBaseline, spacing: Medida.xs) {
            importe(c.valor).lineLimit(1).minimumScaleFactor(0.6).contentTransition(.numericText())
            if !c.detalle.isEmpty {
                Text(c.detalle).font(Letra.pie).monospacedDigit().foregroundStyle(c.baja ? Lienzo.negativo : Lienzo.tintaSecundaria).lineLimit(1).fixedSize()
            }
        }
        return Group {
            if sola { HStack { nombre; Spacer(minLength: Medida.s); cifra } } else { VStack(alignment: .leading, spacing: Medida.xxs) { nombre; cifra } }
        }
        .padding(.horizontal, 14).padding(.vertical, 10)
        .frame(maxWidth: .infinity, minHeight: sola ? 56 : 68, alignment: .leading)
        .background(Lienzo.tarjeta, in: RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    // Los céntimos, en pequeño.
    private func importe(_ v: Double) -> Text {
        let t = CifraFin.texto(v, oculto: oculto)
        let color = v < 0 ? Lienzo.negativo : Lienzo.tinta
        guard let coma = t.lastIndex(of: ",") else { return Text(t).font(Letra.cifraCasilla).foregroundStyle(color) }
        return Text(String(t[..<coma])).font(Letra.cifraCasilla).foregroundStyle(color) + Text(String(t[coma...])).font(Letra.detalle).foregroundStyle(color)
    }
}

// La hoja de una cuenta (openCuentaMovil): su saldo, apuntar o ajustar, y los últimos movimientos.
struct FichaCuentaFin: View {
    @Environment(AppCoordinator.self) private var c
    let cta: ModeloCuentas.Cuenta
    let oculto: Bool
    let abrir: (FilaMov) -> Void
    let movimiento: () -> Void
    let ajustar: () -> Void
    @State private var filas: [FilaMov]?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.s) {
                Text(cta.nombre + ".").font(Letra.seccion).foregroundStyle(Lienzo.tinta).accessibilityAddTraits(.isHeader)
                VStack(alignment: .leading, spacing: 2) {
                    Text(CifraFin.texto(cta.saldo, oculto: oculto)).font(Letra.cifraCentro).foregroundStyle(cta.saldo < 0 ? Lienzo.negativo : Lienzo.tinta)
                        .lineLimit(1).minimumScaleFactor(0.6)
                    if let d = cta.cambio60, !oculto {
                        Text(abs(d) < 0.005 ? "igual que hace 60 días." : CifraFin.texto(d, oculto: false, signo: true) + " en 60 días.")
                            .font(Letra.pie).monospacedDigit().foregroundStyle(Lienzo.tintaSecundaria)
                    }
                }
                HStack(spacing: Medida.xs) {
                    Button("+ movimiento.", action: movimiento).buttonStyle(.capsula(.oscuro, ancho: true))
                    Button("ajustar el saldo.", action: ajustar).buttonStyle(.capsula(.blanco, ancho: true))
                }
                if let filas {
                    if filas.isEmpty {
                        Text("todavía no hay movimientos en esta cuenta.").font(Letra.detalle).foregroundStyle(Lienzo.tintaSecundaria).padding(.top, Medida.s)
                    } else {
                        ListaMovs(filas: filas, oculto: oculto, abrir: abrir).padding(.top, Medida.xs)
                    }
                } else {
                    ProgressView().tint(Lienzo.tintaTerciaria).frame(maxWidth: .infinity).padding(.top, Medida.l)
                }
            }
            .padding(Medida.margen).padding(.top, Medida.s)
        }
        .fondoLienzo()
        .presentationDetents([.medium, .large])
        .task {
            let dato = (try? JSONSerialization.data(withJSONObject: ["account": cta.id])).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
            guard let motor = try? await motorListo(c), let r = try? await motor.llamar("buscar", [dato], como: ModeloBusqueda.self) else { filas = []; return }
            filas = Array(r.grupos.flatMap(\.filas).prefix(6))
        }
    }
}
