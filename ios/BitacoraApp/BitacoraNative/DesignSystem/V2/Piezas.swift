import SwiftUI
import UIKit

// Piezas base de Bitácora 2.0: estilos de botón táctiles, iconos cuadrados, la marca «b.» y chips.

// MARK: - Toque

/// Todo lo pulsable usa esto (o EstiloCapsula, que lo lleva dentro): se hunde con muelle, baja un punto de brillo y da un
/// toque ligero al apoyar. Nunca un Button con .plain sin estado de pulsado.
struct Pulsable: ButtonStyle {
    var escala: CGFloat = 0.96
    var haptica = true

    func makeBody(configuration: Configuration) -> some View {
        CuerpoPulsable(etiqueta: configuration.label, pulsado: configuration.isPressed, escala: escala, haptica: haptica)
    }
}

/// 3.14 (toques que no se notaban): dentro de un scroll, iOS no avisa de que el dedo está apoyado hasta pasados unos 150 ms,
/// así que un toque rápido se hundía y volvía en el mismo fotograma. Lo pulsado se mantiene a la vista 90 ms como mínimo.
/// La acción no espera: esto es solo lo que se ve.
struct PulsadoVisible: ViewModifier {
    let pulsado: Bool
    @Binding var visto: Bool
    @State private var desde = Date.distantPast

    func body(content: Content) -> some View {
        content.onChange(of: pulsado) { _, ahora in
            if ahora { desde = Date(); visto = true; return }
            let resto = 0.09 - Date().timeIntervalSince(desde)
            guard resto > 0 else { visto = false; return }
            let mio = desde
            DispatchQueue.main.asyncAfter(deadline: .now() + resto) { if desde == mio { visto = false } }
        }
    }
}

private struct CuerpoPulsable<Etiqueta: View>: View {
    let etiqueta: Etiqueta
    let pulsado: Bool
    let escala: CGFloat
    let haptica: Bool
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    @Environment(\.isEnabled) private var activo
    @State private var visto = false

    var body: some View {
        etiqueta
            .scaleEffect(visto && !sinMovimiento ? escala : 1)
            .opacity(activo ? 1 : 0.45)
            .animation(visto ? Muelle.toque : Muelle.soltar, value: visto)
            .modifier(PulsadoVisible(pulsado: pulsado, visto: $visto))
            .sensoryFeedback(.impact(weight: .light, intensity: 0.55), trigger: pulsado) { _, ahora in haptica && ahora }
    }
}

extension ButtonStyle where Self == Pulsable {
    static var pulsable: Pulsable { Pulsable() }
    static func pulsable(_ escala: CGFloat) -> Pulsable { Pulsable(escala: escala) }
}

/// Botón cápsula (foto 3: «Reflect» negro, «Personalize» gris). `ancho: true` ocupa toda la fila.
struct EstiloCapsula: ButtonStyle {
    enum Tono { case oscuro, claro, naranja, blanco }
    var tono: Tono = .oscuro
    var ancho = false
    var alto: CGFloat = Medida.alturaControl

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(Letra.boton)
            .lineLimit(1)
            .foregroundStyle(tinta)
            .padding(.horizontal, 20)
            .frame(maxWidth: ancho ? .infinity : nil, minHeight: alto)
            .background(fondo, in: Capsule())
            .overlay { if tono == .blanco { Capsule().strokeBorder(Lienzo.filo) } }
            .contentShape(Capsule())
            .modifier(CapsulaPulsada(pulsado: configuration.isPressed))
    }

    private var fondo: Color {
        switch tono {
        case .oscuro, .naranja: Lienzo.oscuro   // 3.8: los botones primarios pasan a negro
        case .claro: Lienzo.sutil
        case .blanco: Lienzo.tarjeta
        }
    }
    private var tinta: Color {
        switch tono {
        case .oscuro, .naranja: Lienzo.sobreOscuro
        case .claro, .blanco: Lienzo.tinta
        }
    }
}

private struct CapsulaPulsada: ViewModifier {
    let pulsado: Bool
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    @Environment(\.isEnabled) private var activo
    @State private var visto = false

    func body(content: Content) -> some View {
        content
            .scaleEffect(visto && !sinMovimiento ? 0.95 : 1)
            .brightness(visto ? -0.04 : 0)
            .opacity(activo ? 1 : 0.45)
            .animation(visto ? Muelle.toque : Muelle.soltar, value: visto)
            .modifier(PulsadoVisible(pulsado: pulsado, visto: $visto))
            .sensoryFeedback(.impact(weight: .light, intensity: 0.6), trigger: pulsado) { _, ahora in ahora }
    }
}

extension ButtonStyle where Self == EstiloCapsula {
    static var capsula: EstiloCapsula { EstiloCapsula() }
    static func capsula(_ tono: EstiloCapsula.Tono, ancho: Bool = false) -> EstiloCapsula { EstiloCapsula(tono: tono, ancho: ancho) }
}

/// Botón redondo de icono (volver, cerrar, ajustes): círculo de 40 negro o blanco.
struct BotonRedondo: View {
    enum Tono { case oscuro, blanco, sutil }
    let sistema: String          // SF Symbol de control (chevron.left, xmark, ellipsis…): solo para controles, no para apartados
    var tono: Tono = .blanco
    var tamano: CGFloat = 40
    var etiqueta: String
    let accion: () -> Void

    var body: some View {
        Button(action: accion) {
            Image(systemName: sistema)
                .font(.system(size: tamano * 0.36, weight: .bold, design: .rounded))
                .foregroundStyle(tono == .oscuro ? Lienzo.sobreOscuro : Lienzo.tinta)
                .frame(width: tamano, height: tamano)
                .background(fondo, in: Circle())
                .overlay { if tono == .blanco { Circle().strokeBorder(Lienzo.filo) } }
                .frame(minWidth: Medida.toque, minHeight: Medida.toque)
                .contentShape(Circle())
        }
        .buttonStyle(Pulsable(escala: 0.9))
        .accessibilityLabel(etiqueta)
    }

    private var fondo: Color {
        switch tono { case .oscuro: Lienzo.oscuro; case .blanco: Lienzo.tarjeta; case .sutil: Lienzo.sutil }
    }
}

// MARK: - Iconos cuadrados

/// Icono «cuadrangulado» (foto 1, abajo): cuadrado de esquinas continuas, relleno, con el dibujo del catálogo de Bitácora
/// (`Icono`, mismos ids: "plan", "finanzas", "transporte"…) en contraste dentro.
struct IconoCuadrado: View {
    enum Tono {
        case claro      // gris sutil + tinta (listas, filas)
        case blanco     // blanco + tinta (sobre lienzo gris)
        case oscuro     // negro + blanco (destacado)
        case naranja    // naranja + negro (activo, acción)
        case suave      // tinte naranja + naranja profundo (seleccionado)
        case translucido // blanco al 10 % + blanco (dentro de lo oscuro: modal, tarjetas negras)
        case modal      // 3.8: blanco al 10 % + blanco fijo, sin detalle azul (modal de apuntar, grafito en los dos modos)
    }
    let id: String
    var tono: Tono = .claro
    var tamano: CGFloat = Medida.icono
    /// Una imagen del catálogo (plantilla) en lugar del icono por `id`: los símbolos de cada tipo de evento (3.7).
    var imagen: String? = nil

    var body: some View {
        RoundedRectangle(cornerRadius: tamano * 0.3, style: .continuous)
            .fill(fondo)
            .overlay {
                if tono == .blanco {
                    RoundedRectangle(cornerRadius: tamano * 0.3, style: .continuous).strokeBorder(Lienzo.filo)
                }
            }
            .overlay {
                if let imagen {
                    Image(imagen).resizable().scaledToFit().frame(width: tamano * 0.52, height: tamano * 0.52)
                        .foregroundStyle(tinta)
                } else {
                    Icono(id: Icono.deVista(id), activo: tono == .oscuro, detalle: tono == .modal ? Lienzo.sobreModal : Lienzo.naranja)
                        .scaleEffect(tamano * 0.56 / 24)
                        .foregroundStyle(tinta)
                }
            }
            .frame(width: tamano, height: tamano)
            .accessibilityHidden(true)
    }

    private var fondo: Color {
        switch tono {
        case .claro: Lienzo.sutil
        case .blanco: Lienzo.tarjeta
        case .oscuro: Lienzo.oscuro
        case .naranja: Lienzo.naranja
        case .suave: Lienzo.naranjaSuave
        case .translucido, .modal: Color.white.opacity(0.1)
        }
    }
    private var tinta: Color {
        switch tono {
        case .oscuro, .translucido: Lienzo.sobreOscuro
        case .modal: Lienzo.sobreModal
        case .naranja: Lienzo.sobreNaranja
        case .suave: Lienzo.naranjaProfundo
        case .claro, .blanco: Lienzo.tinta
        }
    }
}

// MARK: - Marca

/// El símbolo «b.»: la b de Poppins en un cuadrado carbón con el punto naranja (img/marca/icono-512.png).
// 3.6: el logo es el icono que cada cual tiene elegido en Ajustes (IconoAppSelector), no una b. dibujada aparte.
struct LogoB: View {
    var tamano: CGFloat = 28
    @AppStorage(IconoAppSelector.claveElegido) private var elegido = ""

    var body: some View {
        Image(IconoAppSelector.muestra(de: elegido))
            .resizable()
            .interpolation(.high)
            .aspectRatio(1, contentMode: .fill)
            .frame(width: tamano, height: tamano)
            .clipShape(RoundedRectangle(cornerRadius: tamano * 0.2237, style: .continuous))
            .onAppear {
                let actual = UIApplication.shared.alternateIconName ?? ""
                if actual != elegido { elegido = actual }
            }
            .accessibilityHidden(true)
    }
}

/// Cabecera de marca (foto 2, «Vorb»): la b. y «bitácora» en pequeño; a la derecha, lo que la pantalla necesite.
struct CabeceraMarca<Derecha: View>: View {
    @ViewBuilder var derecha: () -> Derecha

    var body: some View {
        HStack(spacing: Medida.xs) {
            LogoB(tamano: 26)
            Text("bitácora").font(Letra.marca).foregroundStyle(Lienzo.tinta).kerning(-0.3)
            Spacer(minLength: Medida.xs)
            derecha()
        }
        .frame(minHeight: Medida.toque)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("bitácora")
    }
}

extension CabeceraMarca where Derecha == EmptyView {
    init() { derecha = { EmptyView() } }
}

/// Cabecera de una página de apartado: volver (si hay pila), título en pequeño-grande y acciones a la derecha.
struct CabeceraPagina<Derecha: View>: View {
    let titulo: String
    var subtitulo: String?
    var volver: (() -> Void)?
    /// Lo que no cabe junto al título (un selector): en su propia fila.
    var debajo = false
    @ViewBuilder var derecha: () -> Derecha
    @Environment(\.paginaDelMenu) private var delMenu

    // 3.7 (STOIC): el título grande y centrado con su línea gris debajo; las acciones, en círculos
    // arriba a la derecha (3.18: antes iban en una fila propia bajo el título y se comían pantalla).
    // 15-12: en páginas abiertas desde el menú (delMenu && volver == nil) el título va en la barra de navegación
    // (.principal) junto al botón de volver del sistema, sin desplazamientos negativos que lo tapen.
    private var enBarra: Bool { delMenu && volver == nil }

    var body: some View {
        VStack(spacing: Medida.xs) {
            if let volver {
                HStack {
                    BotonRedondo(sistema: "chevron.left", tono: .oscuro, etiqueta: "volver", accion: volver)
                    Spacer()
                    derecha()
                }
            }
            if !enBarra || (subtitulo != nil && !(subtitulo?.isEmpty ?? true)) {
                VStack(spacing: 4) {
                    if !enBarra {
                        Text(titulo).font(Letra.titulo).foregroundStyle(Lienzo.tinta).kerning(-0.7)
                            .multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.7)
                            .accessibilityAddTraits(.isHeader)
                    }
                    if let subtitulo, !subtitulo.isEmpty {
                        Text(subtitulo).font(Letra.cuerpo).foregroundStyle(Lienzo.tintaSecundaria)
                            .multilineTextAlignment(.center).lineLimit(2)
                    }
                }
                .frame(maxWidth: .infinity)
                .padding(.top, volver == nil && !enBarra ? Medida.xs : 0)
                .overlay(alignment: .topTrailing) { if volver == nil, !enBarra, !debajo { HStack(spacing: 0) { derecha() }.padding(.top, Medida.xxs) } }
            }
            if volver == nil, debajo {
                HStack(spacing: Medida.xs) { derecha() }.padding(.top, Medida.xxs)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.bottom, Medida.xxs)
        .subirConPestana()
        .toolbar {
            if enBarra {
                ToolbarItem(placement: .principal) {
                    Text(titulo)
                        .font(Tipo.poppins(22, .bold, estilo: .title2))
                        .foregroundStyle(Lienzo.tinta)
                        .kerning(-0.5)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                        .accessibilityAddTraits(.isHeader)
                }
                if Derecha.self != EmptyView.self, !debajo { AccionesBarra { HStack(spacing: 0) { derecha() } } }
            }
        }
    }
}

// Las acciones de una página, arriba a la derecha. Sin el cristal que iOS 26 pone detrás: ya llevan su círculo.
private struct AccionesBarra<Contenido: View>: ToolbarContent {
    @ViewBuilder let contenido: () -> Contenido

    var body: some ToolbarContent {
        if #available(iOS 26.0, *) {
            ToolbarItem(placement: .topBarTrailing) { contenido() }.sharedBackgroundVisibility(.hidden)
        } else {
            ToolbarItem(placement: .topBarTrailing) { contenido() }
        }
    }
}

private struct PaginaDelMenuClave: EnvironmentKey { static let defaultValue = false }

extension EnvironmentValues {
    var paginaDelMenu: Bool {
        get { self[PaginaDelMenuClave.self] }
        set { self[PaginaDelMenuClave.self] = newValue }
    }
}

extension CabeceraPagina where Derecha == EmptyView {
    init(titulo: String, subtitulo: String? = nil, volver: (() -> Void)? = nil) {
        self.titulo = titulo; self.subtitulo = subtitulo; self.volver = volver; derecha = { EmptyView() }
    }
}

/// Título de sección que precede a una tarjeta, con acción opcional a la derecha.
/// 3.2 (petición de Alejandro): sin mayúsculas completas ni espaciado de versalitas. Solo la primera letra en mayúscula
/// («este mes.» → «Este mes.»), en `Letra.rotulo` y tinta secundaria (la terciaria no llegaba a 3:1 sobre el lienzo).
struct EtiquetaSeccion: View {
    let texto: String
    var accion: (titulo: String, hacer: () -> Void)?

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(texto.conMayusculaInicial.conPuntoFinal).font(Letra.rotulo).foregroundStyle(Lienzo.tintaSecundaria)
                .accessibilityAddTraits(.isHeader)
            Spacer()
            if let accion {
                Button(action: accion.hacer) {
                    // Área táctil de 44 sin cambiar el alto de la cabecera: el relleno amplía el toque y el negativo lo
                    // quita del diseño.
                    Text(accion.titulo).font(Letra.pieFuerte).estiloEnlace()
                        .padding(.vertical, 14).padding(.horizontal, Medida.xs)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.pulsable(0.94))
                .padding(.vertical, -14).padding(.horizontal, -Medida.xs)
            }
        }
        .padding(.horizontal, Medida.xxs)
    }
}

// MARK: - Chips

/// Etiqueta pequeña en cápsula (categoría, estado, «hoy»).
struct Chip: View {
    enum Tono { case sutil, naranja, oscuro, blanco, verde }
    let texto: String
    var tono: Tono = .sutil
    var icono: String?

    var body: some View {
        HStack(spacing: 4) {
            if let icono { Image(systemName: icono).font(.system(size: 10, weight: .bold)) }
            Text(texto).font(Letra.pieFuerte).lineLimit(1)
        }
        .padding(.horizontal, 10).frame(height: 24)
        .foregroundStyle(tinta)
        .background(fondo, in: Capsule())
    }

    private var fondo: Color {
        switch tono {
        case .sutil: Lienzo.sutil
        case .naranja: Lienzo.naranjaSuave
        case .oscuro: Lienzo.oscuro
        case .blanco: Lienzo.tarjeta
        case .verde: Lienzo.positivo.opacity(0.12)
        }
    }
    private var tinta: Color {
        switch tono {
        case .naranja: Lienzo.naranjaProfundo
        case .oscuro: Lienzo.sobreOscuro
        case .verde: Lienzo.positivo
        case .sutil, .blanco: Lienzo.tinta
        }
    }
}

/// Puntito de color (semana, tipo de cosa).
struct Puntito: View {
    var color: Color
    var tamano: CGFloat = 5
    var body: some View { Circle().fill(color).frame(width: tamano, height: tamano).accessibilityHidden(true) }
}
