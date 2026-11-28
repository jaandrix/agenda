import SwiftUI

// Piezas propias de Rutinas. AnilloProgreso vive ya en DesignSystem/V2.

/// Siete puntitos de lunes a domingo: hechos en el verde de rutina, pendientes en gris, los días que no tocan más
/// tenues, y hoy con un aro naranja. Al marcar, el de hoy late una vez.
struct PuntosSemana: View {
    let dias: [DiaRutina]
    private let tamano: CGFloat = 6
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento

    var body: some View {
        HStack(spacing: 5) {
            ForEach(dias) { d in
                Puntito(color: color(d), tamano: tamano)
                    .phaseAnimator([false, true], trigger: d.hecho) { p, fase in
                        p.scaleEffect(fase && d.esHoy && !sinMovimiento ? 1.6 : 1)
                    } animation: { fase in fase ? Muelle.toque : Muelle.soltar }
                    .frame(width: tamano + 5, height: tamano + 5)
                    .overlay { if d.esHoy { Circle().strokeBorder(Lienzo.naranja, lineWidth: 1.2) } }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(dias.filter(\.hecho).count) días hechos esta semana")
    }

    private func color(_ d: DiaRutina) -> Color {
        if d.hecho { return Lienzo.Punto.rutina }
        return d.toca ? Lienzo.sutil : Lienzo.sutilSuave
    }
}

/// 3.5, rutina con contador: un aro que se llena hacia el objetivo con la cuenta de hoy dentro. Un toque suma uno; lo
/// demás (uno menos, poner el valor, a cero) va en el menú al mantener pulsado, que pone RutinasView.
struct ContadorRutina: View {
    let cuenta: Int
    let objetivo: Int
    let hecha: Bool
    let etiqueta: String
    let sumar: () -> Void
    private let lado: CGFloat = 30
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento

    var body: some View {
        Button(action: sumar) {
            ZStack {
                Circle().strokeBorder(Lienzo.filoFuerte, lineWidth: 2)
                Circle()
                    .inset(by: 1)
                    .trim(from: 0, to: objetivo > 0 ? min(1, CGFloat(cuenta) / CGFloat(objetivo)) : 0)
                    .stroke(Lienzo.Punto.rutina, style: StrokeStyle(lineWidth: 2, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                    .animation(Muelle.o(Muelle.expandir, reducido: sinMovimiento), value: cuenta)
                if hecha { Circle().fill(Lienzo.Punto.rutina) }
                Text("\(cuenta)").font(Letra.etiqueta).monospacedDigit()
                    .foregroundStyle(hecha ? Lienzo.sobreOscuro : Lienzo.tinta)
                    .contentTransition(.numericText())
                    .minimumScaleFactor(0.6)
                    .lineLimit(1)
                    .padding(.horizontal, 3)
            }
            .frame(width: lado, height: lado)
            .frame(width: Medida.toque, height: Medida.toque)
            .contentShape(Rectangle())
        }
        .buttonStyle(Pulsable(escala: 0.85, haptica: false))
        .accessibilityLabel("\(etiqueta): \(cuenta) de \(objetivo)")
        .accessibilityHint("toca para sumar uno; mantén para corregir")
    }
}
