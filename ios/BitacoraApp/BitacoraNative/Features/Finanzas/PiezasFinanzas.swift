import SwiftUI

// Piezas propias de Finanzas. ChipCifra, BarraFina, FilaDato, FilaImporte, TarjetaSeccion, TarjetaLista, MenuRedondo y
// LineaSerie/AreaSerie viven ya en DesignSystem/V2.

/// Acceso rápido: icono cuadrado grande sobre una tarjeta y su nombre debajo (gasto, ingreso, traspaso, importar).
struct BotonAcceso: View {
    let titulo: String
    let icono: String          // clave de IconosCategorias.xcassets
    var destacado = false
    let accion: () -> Void

    var body: some View {
        Button(action: accion) {
            // 3.7 (teselas de STOIC): el rótulo arriba, el icono debajo, sin filete ni sombra.
            VStack(spacing: Medida.s) {
                Text(titulo).font(Letra.pieFuerte).foregroundStyle(Lienzo.tinta).lineLimit(1).minimumScaleFactor(0.85)
                IconoFinanzas(clave: icono, tono: destacado ? .naranja : .claro, tamano: Medida.iconoGrande)
            }
            .frame(maxWidth: .infinity)
            .padding(.top, Medida.s).padding(.bottom, Medida.m)
            .background(Lienzo.tarjeta, in: RoundedRectangle(cornerRadius: Medida.radioTesela, style: .continuous))
            .contentShape(RoundedRectangle(cornerRadius: Medida.radioTesela, style: .continuous))
        }
        .buttonStyle(.pulsable(0.94))
        .accessibilityLabel(titulo)
    }
}

/// Un icono del set de categorías de Finanzas en el cuadrado de IconoCuadrado (mismos radios y tonos).
struct IconoFinanzas: View {
    enum Tono { case claro, naranja, oscuro, translucido }
    let clave: String
    var tono: Tono = .claro
    var tamano: CGFloat = Medida.icono

    var body: some View {
        RoundedRectangle(cornerRadius: tamano * 0.3, style: .continuous)
            .fill(fondo)
            .overlay {
                Image(IconosCategoria.imagen(clave)).renderingMode(.template).resizable().scaledToFit()
                    .foregroundStyle(tinta).padding(tamano * 0.24)
            }
            .frame(width: tamano, height: tamano)
            .accessibilityHidden(true)
    }

    private var fondo: Color {
        switch tono {
        case .claro: Lienzo.sutil
        case .naranja: Lienzo.naranja
        case .oscuro: Lienzo.oscuro
        case .translucido: Color.white.opacity(0.1)
        }
    }
    private var tinta: Color {
        switch tono {
        case .claro: Lienzo.tinta
        case .naranja: Lienzo.sobreNaranja
        case .oscuro, .translucido: Lienzo.sobreOscuro
        }
    }
}

/// Texto de dinero que se puede esconder («•••») con el signo tipográfico.
enum CifraFin {
    static func texto(_ v: Double, oculto: Bool, signo: Bool = false) -> String {
        guard !oculto else { return "•••" }
        guard signo else { return FormatoFin.dinero(v) }
        return (v > 0 ? "+" : v < 0 ? "−" : "") + FormatoFin.dinero(abs(v))
    }
}

/// 3.17: las pestañas de Finanzas, solo texto: la elegida, en negrita.
struct PestanasTexto<Valor: Hashable>: View {
    let opciones: [(valor: Valor, titulo: String)]
    let elegida: Valor
    let elegir: (Valor) -> Void

    var body: some View {
        HStack(spacing: 0) {
            ForEach(opciones, id: \.valor) { o in
                let on = o.valor == elegida
                if o.valor != opciones.first?.valor { Spacer(minLength: Medida.xs) }
                Button { elegir(o.valor) } label: {
                    // El ancho es siempre el de la negrita: al elegir, las demás no se mueven.
                    Text(o.titulo).font(Letra.tituloTarjeta).opacity(on ? 1 : 0)
                        .overlay(alignment: .leading) { if !on { Text(o.titulo).font(Letra.pestanaSuelta).foregroundStyle(Lienzo.tintaSecundaria).accessibilityHidden(true) } }
                        .foregroundStyle(Lienzo.tinta).lineLimit(1).fixedSize()
                        .frame(minHeight: Medida.toque)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.pulsable(0.96))
                .accessibilityLabel(o.titulo)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .padding(.horizontal, Medida.xxs)
        .sensoryFeedback(.selection, trigger: elegida)
    }
}

/// 3.2: la tarjeta de una lista de movimientos. Como TarjetaLista, pero la sombra se dibuja solo con la forma del fondo:
/// `.sombra` sobre la tarjeta entera componía fuera de pantalla todo lo de dentro (textos, iconos) en cada pintado y en
/// cada fila al hacer scroll, que era parte del tirón de Movimientos.
struct TarjetaMovs<Elemento: Identifiable, Fila: View>: View {
    let elementos: [Elemento]
    @ViewBuilder var fila: (Elemento) -> Fila

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(elementos.enumerated()), id: \.element.id) { i, e in
                if i > 0 { SeparadorFila() }
                fila(e)
            }
        }
        .padding(.horizontal, Medida.rellenoTarjeta)
        .padding(.vertical, Medida.xxs)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous)
                .fill(Lienzo.tarjeta)
                .overlay(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous).strokeBorder(Lienzo.filo))
                .sombra(.suave)
        }
    }
}
