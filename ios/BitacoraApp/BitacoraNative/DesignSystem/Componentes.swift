import SwiftUI

// Piezas comunes, sacadas de la PWA móvil. No conocen SyncEngine ni JSON: reciben lo que pintan y qué hacer al tocar.

// .m-check: círculo de 30 con borde de 2; marcado, lleno del color activo con el check encima. Al marcarse se sella
// (160 ms) si no hay movimiento reducido. Los colores se pueden adaptar al fondo (Inicio sobre contexto).
struct BitacoraCheck: View {
    let hecho: Bool
    var acento = false
    var colorActivo: Color = Paleta.acento
    var colorBorde: Color = Paleta.aro
    var colorMarca: Color = Paleta.sobreAcento
    let accion: () -> Void
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    @State private var sello = false

    var body: some View {
        Button {
            if !hecho && !sinMovimiento {
                sello = true
                DispatchQueue.main.asyncAfter(deadline: .now() + Duracion.sello) { sello = false }
            }
            accion()
        } label: {
            CirculoCheck(hecho: hecho, acento: acento, colorActivo: colorActivo, colorBorde: colorBorde, colorMarca: colorMarca)
            .scaleEffect(sello ? 1.1 : 1)
            .animation(sinMovimiento ? nil : .easeOut(duration: Duracion.sello), value: sello)
            .frame(width: max(44, Tipo.tamano(22)), height: max(44, Tipo.tamano(22)))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .sensoryFeedback(.success, trigger: hecho) { antes, ahora in !antes && ahora }
    }
}

// El dibujo del círculo, sin botón: lo comparten BitacoraCheck y las filas que ya son un botón (subtareas del editor).
struct CirculoCheck: View {
    let hecho: Bool
    var acento = false
    var colorActivo: Color = Paleta.acento
    var colorBorde: Color = Paleta.aro
    var colorMarca: Color = Paleta.sobreAcento
    @Environment(\.colorSchemeContrast) private var contraste

    var body: some View {
        ZStack {
            // Con «aumentar contraste», el aro pendiente pasa a la tinta secundaria.
            Circle().strokeBorder(hecho || acento ? colorActivo : (contraste == .increased ? Paleta.textoSecundario : colorBorde), lineWidth: 2)
            if hecho {
                Circle().fill(colorActivo)
                Image(systemName: "checkmark").font(.system(size: Tipo.tamano(10), weight: .heavy)).foregroundStyle(colorMarca)
            }
        }
        // 0.20: de 32 a 22 pt (un 31 % menos) a petición de Alejandro; el aro conserva su trazo de 2 y su color, así
        // que el contraste en asfalto no baja, y el toque sigue siendo de 44.
        .frame(width: Tipo.tamano(22), height: Tipo.tamano(22))
        .accessibilityHidden(true)
    }
}

// Cabecera de un apartado: título enorme en minúscula con el punto en la señal de contexto (renderMobileCabecera) y
// una línea de contexto debajo. Sin barra de navegación grande encima.
struct CabeceraApartado<Accion: View>: View {
    let titulo: String
    var contexto: String?
    @ViewBuilder var accion: () -> Accion

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 2) {
                (Text(titulo).foregroundColor(Paleta.titulo) + Text(".").foregroundColor(Paleta.progreso))
                    .font(Tipo.tituloApartado)
                    .kerning(-0.8)
                    .lineLimit(1).minimumScaleFactor(0.6)
                    .accessibilityAddTraits(.isHeader)
                if let contexto, !contexto.isEmpty {
                    Text(contexto).font(Tipo.poppins(15, .semibold, estilo: .title3)).kerning(-0.2).foregroundStyle(Paleta.textoSecundario)
                        .padding(.top, 2)
                }
            }
            Spacer(minLength: Espacio.s)
            accion()
        }
        .padding(.top, Espacio.s)
    }
}

// Título de sección en minúscula con punto, contador opcional y sin caja (la sección vive sobre el fondo).
struct CabeceraSeccion: View {
    let titulo: String
    var detalle: String?
    var raya = false
    var colorTexto: Color = Paleta.texto
    var colorSuave: Color = Paleta.textoSecundario
    var colorRaya: Color = Paleta.progreso

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text(titulo).font(Tipo.subtitulo).foregroundStyle(colorTexto).accessibilityAddTraits(.isHeader)
                Spacer()
                if let detalle { Text(detalle).font(Tipo.pie).foregroundStyle(colorSuave) }
            }
            // .m-dia-raya: una rayita corta debajo del título del día.
            if raya { Capsule().fill(colorRaya).frame(width: 28, height: 3) }
        }
        .padding(.top, Espacio.l)
        .padding(.bottom, Espacio.xs)
    }
}

extension VerticalAlignment {
    private enum PrimeraLinea: AlignmentID {
        static func defaultValue(in d: ViewDimensions) -> CGFloat { d[VerticalAlignment.center] }
    }
    // El centro de la primera línea de texto de una fila: ahí cae el centro del círculo de marcar.
    static let primeraLinea = VerticalAlignment(PrimeraLinea.self)
}

// Pone en `primeraLinea` el centro visual de la primera línea (la mitad de la altura de la x de Poppins por encima
// de la línea base), con Dynamic Type y el tamaño de letra de la app.
struct EnPrimeraLinea: ViewModifier {
    let tamano: CGFloat
    @ScaledMetric(relativeTo: .body) private var escala: CGFloat = 1
    func body(content: Content) -> some View {
        let mitad = Tipo.tamano(tamano) * 0.3 * escala
        return content.alignmentGuide(.primeraLinea) { $0[.firstTextBaseline] - mitad }
    }
}

extension View {
    func enPrimeraLinea(_ tamano: CGFloat) -> some View { modifier(EnPrimeraLinea(tamano: tamano)) }
}

// La fila de todo lo que se marca (Inicio, Plan, rutinas, pendientes sin día, Despensa y la cesta). Hasta la 0.20 el
// círculo se centraba en el bloque entero: con detalle debajo (o un detalle vacío, como en Despensa) quedaba más bajo
// que el nombre. Ahora su centro va al de la primera línea del título, tenga las líneas que tenga.
struct FilaCirculo<Delante: View, Texto: View, Cola: View>: View {
    let hecho: Bool
    var acento = false
    var colorAcento: Color = Paleta.acento
    var colorAro: Color = Paleta.aro
    var colorSobreAcento: Color = Paleta.sobreAcento
    var tamanoTitulo: CGFloat = 16
    // En vez del círculo, un icono que no se marca (los exámenes de Estudios), en el mismo hueco.
    var icono: String? = nil
    let marcar: () -> Void
    let abrir: () -> Void
    @ViewBuilder var delante: () -> Delante
    @ViewBuilder var texto: () -> Texto
    @ViewBuilder var cola: () -> Cola

    var body: some View {
        HStack(alignment: .primeraLinea, spacing: Espacio.s) {
            delante()
            if let icono {
                Image(systemName: icono).foregroundStyle(Paleta.textoSecundario).frame(width: 44, height: 44).accessibilityHidden(true)
            } else {
                BitacoraCheck(hecho: hecho, acento: acento, colorActivo: colorAcento, colorBorde: colorAro, colorMarca: colorSobreAcento, accion: marcar)
            }
            Button(action: abrir) {
                VStack(alignment: .leading, spacing: 2) { texto() }
                    .padding(.vertical, 10)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .enPrimeraLinea(tamanoTitulo)
            cola()
        }
    }
}

// Fila de la agenda: hora en columna fija, círculo, título y nota, filete continuo debajo. Lo arrastrado o en curso en
// el acento. Tocar el texto abre; el círculo solo marca. Los colores se adaptan al fondo (Inicio sobre contexto).
struct FilaAgenda: View {
    private var prioridadTexto: Text {
        guard let p = prioridad, !hecho else { return Text("") }
        // Tinta (0.25): sin color, la prioridad va por peso. Alta en negrita y tinta plena, media en tinta al 70 %, baja
        // en el gris secundario y sin peso.
        if Paleta.mono {
            let peso: Font.Weight = p == "alta" ? .bold : p == "media" ? .semibold : .regular
            let tinta = p == "alta" ? colorTexto : p == "media" ? colorTexto.opacity(0.7) : colorSuave
            return Text(p + ". ").font(Tipo.poppins(16.5, peso, estilo: .body)).foregroundStyle(tinta)
        }
        // Colores de la web (.prio-etq): alta #e5484d, media #d98a0b, baja #4c8df6. En los temas claros, una variante más
        // oscura para llegar a 4,5:1 sobre el fondo; ya hecha, hereda el color al 60 %.
        let color = Color.delTema { k in
            switch p {
            case "alta": return UIColor(rgb: k.oscuro ? 0xE5484D : 0xC8363B)
            case "media": return UIColor(rgb: k.oscuro ? 0xD98A0B : 0x9A5B00)
            default: return UIColor(rgb: k.oscuro ? 0x4C8DF6 : 0x2463C9)
            }
        }
        return Text(p + ". ").foregroundStyle(hecho ? color.opacity(0.6) : color)
    }
    let hora: String?
    let titulo: String
    var notas = ""
    let hecho: Bool
    var acento = false
    var mostrarHora = true
    var colorTexto: Color = Paleta.texto
    var colorSuave: Color = Paleta.textoSecundario
    var colorAcento: Color = Paleta.acento
    var colorFilo: Color = Paleta.borde
    var colorSobreAcento: Color = Paleta.sobreAcento
    var colorAro: Color = Paleta.aro
    // «alta», «media» o «baja»: delante del nombre y en su color, como en la web (prioEtiqueta).
    var prioridad: String? = nil
    // 0.27: «hechas/total» de las subtareas detrás del nombre, como plannerSubCuenta (en tinta fuerte al completarse).
    var subtareas = 0
    var subHechas = 0
    let marcar: () -> Void
    var abrir: (() -> Void)?

    private var etiquetaAccesible: String {
        var partes: [String] = []
        if let hora { partes.append(hora) }
        if let prioridad { partes.append("prioridad " + prioridad) }
        partes.append(titulo)
        if subtareas > 0 { partes.append("\(subHechas) de \(subtareas) subtareas") }
        return partes.joined(separator: ", ")
    }

    private var cuentaTexto: Text {
        guard subtareas > 0 else { return Text("") }
        let lleno = subHechas == subtareas
        return Text("  \(subHechas)/\(subtareas)").font(Tipo.poppins(12.5, lleno ? .bold : .regular, estilo: .caption)).monospacedDigit()
            .foregroundStyle(lleno ? colorTexto : colorSuave)
    }

    var body: some View {
        FilaCirculo(hecho: hecho, acento: acento, colorAcento: colorAcento, colorAro: colorAro, colorSobreAcento: colorSobreAcento,
                    tamanoTitulo: 16.5, marcar: marcar, abrir: abrir ?? marcar) {
            if mostrarHora {
                Text(hora ?? "")
                    .font(Tipo.poppins(14, .semibold, estilo: .footnote)).monospacedDigit()
                    .foregroundStyle(acento && !hecho ? colorAcento : colorSuave)
                    .frame(width: Tipo.tamano(46), alignment: .leading)
                    .enPrimeraLinea(14)
            }
        } texto: {
            // En tinta, lo arrastrado o en curso no tiene un color que lo distinga: va en negrita (y su aro, entero).
            (prioridadTexto + Text(titulo) + cuentaTexto)
                .font(Tipo.poppins(16.5, Paleta.mono && acento && !hecho ? .bold : .semibold, estilo: .body))
                .foregroundStyle(hecho ? colorSuave : (acento ? colorAcento : colorTexto))
                .strikethrough(hecho, color: colorSuave)
                .multilineTextAlignment(.leading)
            if !notas.isEmpty { Text(notas).font(Tipo.poppins(13.5, .regular, estilo: .footnote)).foregroundStyle(colorSuave).lineLimit(2) }
        } cola: { EmptyView() }
        .padding(.vertical, 4)
        .overlay(alignment: .bottom) { Rectangle().fill(colorFilo).frame(height: 1) }
        .accessibilityElement(children: .combine)
        .accessibilityLabel(etiquetaAccesible)
        .accessibilityValue(hecho ? "hecha" : (acento ? "pendiente, de días anteriores" : "pendiente"))
        .accessibilityAction(named: hecho ? "desmarcar" : "marcar", marcar)
        .accessibilityAction(named: "abrir") { (abrir ?? marcar)() }
    }
}

// Botón de texto («+ tarea.»): una acción contextual, sin caja.
struct AccionTexto: View {
    let texto: String
    var color: Color = Paleta.acento
    let accion: () -> Void

    var body: some View {
        Button(action: accion) {
            Text(texto).font(Tipo.cuerpoFuerte).foregroundStyle(color).frame(minHeight: 44, alignment: .leading)
        }
        .buttonStyle(.plain)
    }
}

// Barra derivada por completo del tema: superficie, tinta y acento. No comparte un azul fijo con Inicio.
struct BarraBitacora: View {
    struct Pestana: Identifiable {
        let id: String
        let titulo: String
        let icono: String
    }
    // Contrato de geometría (probable sin UI): hueco lateral común, icono dentro del hueco, áreas táctiles >= 44 pt.
    // 0.17: barra más baja (62 → 54) y botón central más compacto; la pestaña activa la marca una placa que se desliza.
    static let altoHuecoLateral: CGFloat = 54
    static let tamanoIconoLateral: CGFloat = 28
    static let altoTactilMinimo: CGFloat = 44
    static let diametroCentral: CGFloat = 56
    static let altoBotonCentral: CGFloat = 60
    static let elevacionCentral: CGFloat = 6
    static let duracionLongPress: Double = 0.36

    let pestanas: [Pestana]
    let activa: String
    let elegir: (String) -> Void
    let capturar: () -> Void
    // Mantener pulsado «menú.» (0,36 s): los cinco apartados más usados.
    var mantener: (() -> Void)?
    @Environment(\.dynamicTypeSize) private var letra
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    @Namespace private var placa
    // Pulsación larga de «menú.» (doc 03): aro de progreso, escala 0,97 y un toque suave a los 170 ms si sigue apoyado.
    @State private var presionando = false
    @State private var toquesPresion = 0

    var body: some View {
        let mitad = pestanas.count / 2
        HStack(alignment: .center, spacing: 0) {
            ForEach(pestanas.prefix(mitad)) { boton($0) }
            botonCentral
            ForEach(pestanas.suffix(pestanas.count - mitad)) { boton($0) }
        }
        .padding(.horizontal, 6)
        .padding(.top, 2)
        .frame(minHeight: Self.altoHuecoLateral)
        .animation(sinMovimiento ? nil : .spring(response: 0.22, dampingFraction: 0.86), value: activa)
        .background(alignment: .top) {
            UnevenRoundedRectangle(topLeadingRadius: 22, topTrailingRadius: 22, style: .continuous)
                .fill(Paleta.barra)
                .overlay(alignment: .top) {
                    UnevenRoundedRectangle(topLeadingRadius: 22, topTrailingRadius: 22, style: .continuous)
                        .stroke(Paleta.filoBarra, lineWidth: 1)
                }
                .shadow(color: .black.opacity(0.12), radius: 8, y: -2)
                .ignoresSafeArea(edges: .bottom)
        }
    }

    private func boton(_ p: Pestana) -> some View {
        let on = p.id == activa
        let esMenu = p.id == "mas"
        let largo = esMenu ? mantener : nil
        let base = VStack(spacing: 1) {
                IconoBarra(id: p.icono, activo: on, detalle: Paleta.mono && on ? Paleta.sobreAcento : Paleta.acentoBarra)
                    .foregroundStyle(on ? (Paleta.mono ? Paleta.sobreAcento : Paleta.sobreBarra) : Paleta.sobreBarraSuave)
                    .frame(width: 24, height: 24)
                    .frame(width: 46, height: Self.tamanoIconoLateral)
                    .background {
                        if on {
                            // En tinta la placa es la tinta plena y el icono va invertido encima.
                            RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Paleta.mono ? Paleta.acento : Paleta.tinteBarra)
                                .matchedGeometryEffect(id: "placa", in: placa)
                        }
                    }
                    .overlay {
                        if esMenu && largo != nil {
                            Circle().trim(from: 0, to: presionando ? 1 : 0)
                                .stroke(Paleta.acentoBarra, style: StrokeStyle(lineWidth: 2, lineCap: .round))
                                .rotationEffect(.degrees(-90))
                                .frame(width: 34, height: 34)
                                .opacity(presionando ? 1 : 0)
                                .animation(presionando ? .linear(duration: Self.duracionLongPress) : nil, value: presionando)
                        }
                    }
                    .scaleEffect(esMenu && presionando ? 0.97 : 1)
                    .animation(.easeOut(duration: 0.12), value: presionando)
                if !letra.isAccessibilitySize {
                    Text(p.titulo + ".")
                        .font(Tipo.poppins(10.5, on ? .bold : .medium, estilo: .caption2))
                        .foregroundStyle(on ? Paleta.sobreBarra : Paleta.sobreBarraSuave)
                        .lineLimit(1).minimumScaleFactor(0.75)
                }
            }
            .frame(maxWidth: .infinity, minHeight: Self.altoHuecoLateral, maxHeight: Self.altoHuecoLateral, alignment: .center)
            .contentShape(Rectangle())
            .onTapGesture { elegir(p.id) }
            .onLongPressGesture(minimumDuration: Self.duracionLongPress, maximumDistance: 12) { largo?() } onPressingChanged: { p in
                guard largo != nil else { return }
                presionando = p
                if p {
                    Task { @MainActor in
                        try? await Task.sleep(for: .milliseconds(170))
                        if presionando { toquesPresion += 1 }
                    }
                }
            }
            .sensoryFeedback(.impact(weight: .light, intensity: 0.6), trigger: toquesPresion)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(p.titulo)
            .accessibilityAddTraits(on ? [.isSelected, .isButton] : .isButton)
            .accessibilityAction { elegir(p.id) }
            .modifier(AccionMasUsados(accion: largo))
        return Group {
            if esMenu { base.anchorPreference(key: AnclaMenuKey.self, value: .bounds) { $0 } } else { base }
        }
    }

    private var botonCentral: some View {
        Button(action: capturar) {
            // En tinta, el botón principal: círculo de tinta plena con el icono invertido.
            IconoBarra(id: "apuntar", detalle: Paleta.mono ? Paleta.sobreAcento : Paleta.acento)
                .foregroundStyle(Paleta.mono ? Paleta.sobreAcento : Paleta.texto)
                .scaleEffect(1.12)
                .frame(width: Self.diametroCentral, height: Self.diametroCentral)
                .background(Paleta.mono ? Paleta.acento : Paleta.superficie, in: Circle())
                .overlay(Circle().stroke(Paleta.acento, lineWidth: 2.5))
                .padding(3)
                .background(Paleta.fondo, in: Circle())
        }
        .buttonStyle(.plain)
        .offset(y: -Self.elevacionCentral)
        .frame(width: 70)
        .frame(minHeight: Self.altoBotonCentral)
        .accessibilityLabel("apuntar")
    }
}

// .m-libro-fila: la etiqueta en secundario, puntos guía y la cifra en negrita; filete debajo. Sirve de índice y de cifra.
struct FilaLibro: View {
    let etiqueta: String
    var valor: String = ""
    var acento = false
    var flecha = false

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: Espacio.s) {
            Text(etiqueta).font(Tipo.poppins(15.5, .medium, estilo: .body)).foregroundStyle(Paleta.textoSecundario).lineLimit(1)
            Line().stroke(style: StrokeStyle(lineWidth: 2, dash: [1, 4])).foregroundStyle(Paleta.bordeFuerte).frame(height: 2)
                .accessibilityHidden(true)
            if !valor.isEmpty {
                Text(valor).font(Tipo.poppins(17, .bold, estilo: .body)).monospacedDigit()
                    .foregroundStyle(acento ? Paleta.acento : Paleta.texto).lineLimit(1)
            }
            if flecha { Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundStyle(Paleta.textoApagado) }
        }
        .frame(minHeight: 48)
        .contentShape(Rectangle())
        .overlay(alignment: .bottom) { Rectangle().fill(Paleta.borde).frame(height: 1) }
        .accessibilityElement(children: .combine)
    }

    private struct Line: Shape {
        func path(in r: CGRect) -> Path { Path { p in p.move(to: CGPoint(x: 0, y: r.midY)); p.addLine(to: CGPoint(x: r.maxX, y: r.midY)) } }
    }
}

private struct AccionMasUsados: ViewModifier {
    let accion: (() -> Void)?
    func body(content: Content) -> some View {
        if let accion { content.accessibilityAction(named: "más usados", accion) } else { content }
    }
}

struct AnclaMenuKey: PreferenceKey {
    static var defaultValue: Anchor<CGRect>? = nil
    static func reduce(value: inout Anchor<CGRect>?, nextValue: () -> Anchor<CGRect>?) { value = nextValue() ?? value }
}

// Bocadillo de «más usados.»: superficie sólida, anclado al icono de menú por un pico inferior que apunta a su centro.
// Entra con opacidad y escala de 0,96 a 1 (160 ms); con movimiento reducido, sin escala.
struct SelectorMasUsados: View {
    let apartados: [Apartado]
    var picoCentroX: CGFloat? = nil
    let elegir: (String) -> Void
    let cerrar: () -> Void
    @State private var visible = false
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento

    var body: some View {
        // 3.4 (petición de Alejandro: «el último eslabón de la versión anterior»): con las piezas de V2, la tarjeta blanca,
        // el rótulo de sección y la sombra flotante, como el resto de la app.
        // 3.7 (Alejandro: «sin líneas ni flechas»; y luego, con captura: «una lista en vertical, cada pastilla ocupa lo
        // mismo, lo más cuadrado posible»): una columna de pastillas del mismo ancho, esquinas pequeñas, sin separadores.
        VStack(alignment: .leading, spacing: Medida.xs) {
            Text("más usados.").font(Letra.rotulo).foregroundStyle(Lienzo.tintaSecundaria)
                .padding(.leading, 2)
            VStack(spacing: 6) {
                ForEach(Array(apartados.enumerated()), id: \.element.id) { n, a in
                    Button { elegir(a.vista) } label: { PastillaApartado(nombre: a.nombre, vista: a.vista) }
                        .buttonStyle(.pulsable(0.94))
                        .opacity(visible ? 1 : 0)
                        .scaleEffect(visible || sinMovimiento ? 1 : 0.9)
                        .animation(sinMovimiento ? nil : .easeOut(duration: 0.18).delay(Double(n) * 0.022), value: visible)
                }
            }
        }
        .padding(Medida.s)
        .onAppear { visible = true }
        .padding(.bottom, FormaBocadillo.picoAlto + 4)
        .background {
            GeometryReader { g in
                let x = picoCentroX ?? (g.size.width - 34)
                FormaBocadillo(radio: Medida.radioControl, picoCentroX: x).fill(Lienzo.tarjeta)
                    .overlay(FormaBocadillo(radio: Medida.radioControl, picoCentroX: x).stroke(Lienzo.filo))
                    .sombra(.flotante)
            }
        }
        .accessibilityAction(.escape, cerrar)
    }
}

struct PastillaApartado: View {
    let nombre: String
    let vista: String

    var body: some View {
        HStack(spacing: 6) {
            Icono(id: Icono.deVista(vista), detalle: Lienzo.naranja)
                .scaleEffect(16 / 24)
                .frame(width: 16, height: 16)
                .foregroundStyle(Lienzo.tintaSecundaria)
            Text(nombre).font(Letra.cuerpoFuerte).foregroundStyle(Lienzo.tinta).lineLimit(1)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, minHeight: Medida.alturaPastilla + 4, alignment: .leading)
        .background(Lienzo.sutil.opacity(0.7), in: RoundedRectangle(cornerRadius: Medida.radioPastilla, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: Medida.radioPastilla, style: .continuous))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(nombre)
        .accessibilityAddTraits(.isButton)
    }
}

/// Reparte sus hijos en líneas, de izquierda a derecha, y salta de línea cuando no caben.
struct NubeFluida: Layout {
    var espacio: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let filas = colocar(ancho: proposal.width ?? .infinity, subviews: subviews)
        return CGSize(width: proposal.width ?? filas.map(\.ancho).max() ?? 0, height: filas.last.map { $0.y + $0.alto } ?? 0)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for fila in colocar(ancho: bounds.width, subviews: subviews) {
            for (i, x) in zip(fila.indices, fila.xs) {
                subviews[i].place(at: CGPoint(x: bounds.minX + x, y: bounds.minY + fila.y), proposal: .unspecified)
            }
        }
    }

    private struct Fila { var indices: [Int] = []; var xs: [CGFloat] = []; var ancho: CGFloat = 0; var alto: CGFloat = 0; var y: CGFloat = 0 }

    private func colocar(ancho: CGFloat, subviews: Subviews) -> [Fila] {
        var filas: [Fila] = [Fila()]
        for (i, v) in subviews.enumerated() {
            let t = v.sizeThatFits(.unspecified)
            if !filas[filas.count - 1].indices.isEmpty && filas[filas.count - 1].ancho + espacio + t.width > ancho {
                let ultima = filas[filas.count - 1]
                filas.append(Fila(y: ultima.y + ultima.alto + espacio))
            }
            var f = filas[filas.count - 1]
            let x = f.indices.isEmpty ? 0 : f.ancho + espacio
            f.indices.append(i); f.xs.append(x); f.ancho = x + t.width; f.alto = max(f.alto, t.height)
            filas[filas.count - 1] = f
        }
        return filas
    }
}

struct FormaBocadillo: Shape {
    static let picoAlto: CGFloat = 10
    var radio: CGFloat = 20
    var picoAncho: CGFloat = 18
    var picoCentroX: CGFloat = 200

    func path(in r: CGRect) -> Path {
        let cuerpo = CGRect(x: r.minX, y: r.minY, width: r.width, height: r.height - Self.picoAlto)
        let margen = radio + picoAncho / 2 + 2
        let centro = min(max(picoCentroX, cuerpo.minX + margen), cuerpo.maxX - margen)
        let izq = centro - picoAncho / 2
        let der = centro + picoAncho / 2
        var p = Path(roundedRect: cuerpo, cornerRadius: radio, style: .continuous)
        p.move(to: CGPoint(x: izq, y: cuerpo.maxY - 0.5))
        p.addLine(to: CGPoint(x: centro, y: r.maxY))
        p.addLine(to: CGPoint(x: der, y: cuerpo.maxY - 0.5))
        p.closeSubpath()
        return p
    }
}

// Dirección 02: cabecera de contexto (la información principal sobre `Paleta.contexto`) y una sola hoja de contenido que
// se solapa 26 pt sobre ella. Cada portada decide su altura con lo que mete dentro.
struct CabeceraContexto<Contenido: View>: View {
    let titulo: String
    var detalle: String?
    @ViewBuilder var contenido: () -> Contenido

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                (Text(titulo).foregroundColor(Paleta.titulo) + Text(".").foregroundColor(Paleta.progreso))
                    .font(Tipo.titulo).kerning(-1.2).lineLimit(1).minimumScaleFactor(0.6)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: Espacio.s)
                if let detalle { Text(detalle).font(Tipo.pie).foregroundStyle(Paleta.sobreContextoSuave) }
            }
            contenido()
        }
        .padding(.horizontal, 20).padding(.top, Espacio.s).padding(.bottom, 26 + Espacio.m)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Paleta.contexto.ignoresSafeArea(edges: .top))
    }
}

struct HojaContenido: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(.horizontal, 20).padding(.top, 6).padding(.bottom, Espacio.xl)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Paleta.fondo, in: UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26, style: .continuous))
            .padding(.top, -26)
    }
}

// Barra fina de avance en el color de progreso (estado en texto al lado, nunca solo el color).
struct BarraAvance: View {
    // Qué dice la barra cuando no hay color (tinta, 0.25): lo normal va lleno, lo que va bien hueco y lo que pide
    // atención rayado. En los demás temas solo cuenta el color.
    enum Forma { case llena, hueca, rayada }
    let valor: Double
    var fondo = Paleta.filoContexto
    var color = Paleta.progreso
    var alto: CGFloat = 4
    var forma = Forma.llena

    var body: some View {
        GeometryReader { g in
            let ancho = g.size.width * min(max(valor, 0), 1)
            ZStack(alignment: .leading) {
                Capsule().fill(fondo)
                if Paleta.mono && forma == .hueca {
                    Capsule().strokeBorder(color, lineWidth: min(1.5, alto / 3)).frame(width: max(ancho, alto))
                } else if Paleta.mono && forma == .rayada {
                    Capsule().fill(color).frame(width: ancho)
                        .overlay(Trama(paso: max(3, alto * 0.75)).stroke(Paleta.fondo, lineWidth: 1).clipShape(Capsule()))
                } else {
                    Capsule().fill(color).frame(width: ancho)
                }
            }
        }
        .frame(height: alto)
        .accessibilityHidden(true)
    }
}

