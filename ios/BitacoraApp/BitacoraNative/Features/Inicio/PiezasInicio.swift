import SwiftUI

// Piezas propias de Inicio. TipoPunto, Letra.dia y la cabecera de portada viven ya en DesignSystem/V2.

enum MedidaInicio {
    static let alturaSemana: CGFloat = 78
    static let letraDia: CGFloat = 26, circuloDia: CGFloat = 40   // la letra del día y el círculo del elegido
    static let sobreElMar: CGFloat = 110                          // para que lo último suba por encima de las olas
    static let avatar: CGFloat = 32
    static let puntoSemana: CGFloat = 4.5
    static let puntoFila: CGFloat = 8
    static let sinDiaVisibles = 5
}

// 3.2: título de sección en minúscula con punto, como SeccionPlegable (Letra.seccion), en vez de la etiqueta en
// MAYÚSCULAS de EtiquetaSeccion. Lo usan Inicio, mi perfil y el tiempo; candidato a DesignSystem/V2.
struct TituloSeccion: View {
    let texto: String
    var detalle: String?
    var accion: (titulo: String, hacer: () -> Void)?

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: Medida.xs) {
            Text(texto).font(Letra.seccion).foregroundStyle(Lienzo.tinta)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: Medida.xs)
            if let accion {
                Button(accion.titulo, action: accion.hacer).font(Letra.pieFuerte).estiloEnlace()
                    .frame(minHeight: Medida.toque)
                    .contentShape(Rectangle())
                    .buttonStyle(.pulsable(0.94))
            } else if let detalle {
                Text(detalle).font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria).lineLimit(1)
            }
        }
        .padding(.horizontal, Medida.xxs)
    }
}

// Rótulo suave entre bloques de Inicio: «sin hora.», «mañana.».
struct TituloSuave: View {
    let texto: String
    var body: some View {
        Text(texto).font(Letra.cuerpo).foregroundStyle(Lienzo.tintaSecundaria).padding(.horizontal, Medida.xxs).accessibilityAddTraits(.isHeader)
    }
}

// 3.17: una cosa del día en la lista: la hora, el punto de su ámbito y el título.
struct FilaDia: View {
    let cosa: VistaInicio.Cosa
    var proxima = false
    var plazo: (texto: String, urgente: Bool)?

    private var detalle: String {
        var p: [String] = []
        if cosa.acento && !cosa.hecha { p.append("de antes") }
        if let plazo, !cosa.hecha { p.append(plazo.texto) }
        if let t = cosa.tarea, t.subtareas > 0 { p.append("\(t.subHechas)/\(t.subtareas)") }
        if !cosa.notas.isEmpty { p.append(cosa.notas) }
        return p.joined(separator: ", ")
    }

    var body: some View {
        HStack(spacing: Medida.s) {
            if let h = cosa.hora {
                Text(h).font(proxima ? Letra.horaFuerte : Letra.hora).foregroundStyle(proxima ? Lienzo.tinta : Lienzo.tintaSecundaria)
                    .frame(minWidth: 38, alignment: .leading)
            }
            Puntito(color: cosa.suave ? Lienzo.tintaTerciaria : cosa.ambito.punto, tamano: MedidaInicio.puntoFila)
            VStack(alignment: .leading, spacing: 1) {
                Text(cosa.titulo).font(Letra.cuerpoFuerte)
                    .foregroundStyle(cosa.hecha || cosa.suave ? Lienzo.tintaSecundaria : Lienzo.tinta)
                    .strikethrough(cosa.hecha, color: Lienzo.tintaTerciaria)
                    .lineLimit(2).multilineTextAlignment(.leading)
                if !detalle.isEmpty {
                    Text(detalle).font(Letra.pie).lineLimit(1)
                        .foregroundStyle((cosa.acento || plazo?.urgente == true) && !cosa.hecha ? Lienzo.naranjaProfundo : Lienzo.tintaSecundaria)
                }
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
        .contentShape(Rectangle())
    }
}
