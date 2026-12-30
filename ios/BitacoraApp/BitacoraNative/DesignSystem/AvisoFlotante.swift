import SwiftUI

// Lo que AppCoordinator.avisar enseña arriba: una línea breve o, con lo que llega de fuera, una tarjeta con su detalle.
struct AvisoApp: Equatable, Identifiable {
    let id = UUID()
    var titulo: String
    var detalle = ""
    var error = false
    var conVer = false
    var informa = false

    // Como en la web (showToast): verde si ha salido lo que se buscaba, neutro si solo informa y rojo si algo falla.
    enum Tono { case bien, neutro, error }
    var tono: Tono {
        if error { return .error }
        let t = titulo.lowercased()
        return informa || ["ya está", "ya lo", "aún no", "como mucho", "nada ", "no ", "sin "].contains { t.hasPrefix($0) } ? .neutro : .bien
    }

    // Lo que se tarda en leerlo, como showToast en la web.
    var segundos: Double {
        conVer ? 10 : max(error ? 5 : 3.2, min(9, 1.6 + Double(titulo.count) * 0.06))
    }

    var leido: String {
        [error && !conVer ? "error: \(titulo)" : titulo, detalle].filter { !$0.isEmpty }.joined(separator: " ")
    }

    // aplicarBandejaConector (js/conector.js): qué ha cambiado, y si algo espera o se ha quedado sin aplicar.
    static func deFuera(hechos: [String], origenes: Set<String>, esperan: Int, fallidos: Int) -> AvisoApp? {
        let n = hechos.count
        var partes: [String] = []
        if n > 0 {
            let desde = origenes.count == 1 ? origenes.first! : "fuera de la app"
            partes.append("\(n) \(n == 1 ? "cambio aplicado" : "cambios aplicados") desde \(desde).")
        }
        if esperan > 0 { partes.append("\(esperan) \(esperan == 1 ? "espera" : "esperan") tu validación.") }
        if fallidos > 0 { partes.append("\(fallidos) sin aplicar.") }
        guard !partes.isEmpty else { return nil }
        let que = hechos.prefix(2).map { $0.hasSuffix(".") ? String($0.dropLast()) : $0 }.filter { !$0.isEmpty }
        if !que.isEmpty { partes.append(que.joined(separator: "; ") + (n > 2 ? " y \(n - 2) más." : ".")) }
        return AvisoApp(titulo: partes[0], detalle: partes.dropFirst().joined(separator: " "), error: fallidos > 0, conVer: true, informa: n == 0)
    }
}

// En su propia ventana: así sale una sola vez y encima de cualquier hoja, también de las que abre el sistema. Solo
// recoge los toques de la tarjeta y nunca se hace la principal, para no cerrar el teclado de lo que hay debajo.
@MainActor
final class VentanaAviso: UIWindow {
    private static var actual: VentanaAviso?
    var zona = CGRect.null

    override var canBecomeKey: Bool { false }
    override func point(inside punto: CGPoint, with evento: UIEvent?) -> Bool { zona.contains(punto) }

    static func ensenar(_ c: AppCoordinator) {
        guard let escena = escenaActiva else { return }
        if actual?.windowScene !== escena {
            let v = VentanaAviso(windowScene: escena)
            v.windowLevel = .alert + 1
            v.backgroundColor = .clear
            actual = v
        }
        guard let v = actual else { return }
        let esquema = c.tema.esquema
        v.overrideUserInterfaceStyle = esquema == .dark ? .dark : esquema == .light ? .light : .unspecified
        if v.isHidden || v.rootViewController == nil {
            let raiz = UIHostingController(rootView: CapaAviso().environment(c))
            raiz.view.backgroundColor = .clear
            v.rootViewController = raiz
            v.isHidden = false
        }
    }

    static func anotarZona(_ r: CGRect) { actual?.zona = r }

    static func esconder() {
        actual?.isHidden = true
        actual?.rootViewController = nil
        actual?.zona = .null
    }

    private static var escenaActiva: UIWindowScene? {
        let escenas = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return escenas.first { $0.activationState == .foregroundActive } ?? escenas.first { $0.activationState == .foregroundInactive }
    }

    // Lo que está encima de todo en la ventana de la app.
    static var cima: UIViewController? {
        let ventanas = escenaActiva?.windows.filter { !($0 is VentanaAviso) } ?? []
        var v = (ventanas.first { $0.isKeyWindow } ?? ventanas.first)?.rootViewController
        while let otra = v?.presentedViewController { v = otra }
        return v
    }
}

private struct CapaAviso: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento

    var body: some View {
        ZStack(alignment: .top) {
            Color.clear
            // Con la app bloqueada o en el selector de apps no se enseña lo que dice.
            if let aviso = c.aviso, !c.velo, !c.bloqueada {
                AvisoFlotante(aviso: aviso, ver: { c.verAviso() }, cerrar: { c.quitarAviso() })
                    .id(aviso.id)
                    .transition(.asymmetric(insertion: .identity,
                                            removal: sinMovimiento ? .opacity : .move(edge: .top).combined(with: .opacity)))
            }
        }
        .animation(.easeOut(duration: 0.2), value: c.aviso?.id)
        .ignoresSafeArea(.keyboard)
    }
}

private struct AvisoFlotante: View {
    let aviso: AvisoApp
    let ver: () -> Void
    let cerrar: () -> Void
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    @Environment(\.dynamicTypeSize) private var letra
    @State private var dentro = false
    @State private var arrastre: CGFloat = 0

    var body: some View {
        tarjeta
            .offset(y: dentro || sinMovimiento ? arrastre : -170)
            .opacity(dentro ? 1 : 0)
            .background(GeometryReader { g in
                Color.clear
                    .onAppear { VentanaAviso.anotarZona(g.frame(in: .global)) }
                    .onChange(of: g.frame(in: .global)) { _, r in VentanaAviso.anotarZona(r) }
            })
            .frame(maxWidth: 560)
            .padding(.horizontal, 14).padding(.top, 6)
            .onAppear { withAnimation(.easeOut(duration: 0.25)) { dentro = true } }
    }

    private static func fijo(_ hex: UInt32) -> Color { Color(claro: hex, oscuro: hex) }
    private var fondo: Color {
        switch aviso.tono { case .bien: Self.fijo(0xC9D8F7); case .neutro: Paleta.texto; case .error: Self.fijo(0xC2211F) }
    }
    private var tinta: Color {
        switch aviso.tono { case .bien: Self.fijo(0x0B0F17); case .neutro: Paleta.fondo; case .error: .white }
    }
    // Como en la web (30-12): sello blanco con la marca en azul, y reborde negro grueso en los tres.
    private var sello: Color { aviso.tono == .bien ? .white : tinta }

    private var tarjeta: some View {
        let grande = letra.isAccessibilitySize
        let marco = grande ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(alignment: .center, spacing: 8))
        return marco {
            HStack(alignment: aviso.detalle.isEmpty ? .center : .top, spacing: 12) {
                Image(systemName: aviso.tono == .error ? "exclamationmark" : aviso.tono == .neutro ? "info" : "checkmark")
                    .font(.system(size: 13, weight: .heavy))
                    .foregroundStyle(aviso.tono == .bien ? Self.fijo(0x4A69AD) : fondo)
                    .frame(width: 26, height: 26)
                    .background(sello, in: Circle())
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 3) {
                    Text(aviso.titulo).font(Tipo.poppins(16, .semibold, estilo: .body))
                    if !aviso.detalle.isEmpty {
                        Text(aviso.detalle).font(Tipo.poppins(14, .regular, estilo: .footnote)).opacity(0.86).lineLimit(4)
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityElement(children: .combine)
            }
            if aviso.conVer {
                HStack(spacing: 0) {
                    Button(action: ver) {
                        Text("ver.").font(Tipo.poppins(15, .semibold, estilo: .body)).underline()
                            .frame(minWidth: 44, minHeight: 44).contentShape(Rectangle())
                    }
                    .accessibilityLabel("ver en la bandeja")
                    Button(action: cerrar) {
                        Image(systemName: "xmark").font(.system(size: 13, weight: .bold))
                            .frame(width: 44, height: 44).contentShape(Rectangle())
                    }
                    .accessibilityLabel("cerrar el aviso")
                }
                .buttonStyle(.plain)
            }
        }
        .foregroundStyle(tinta)
        .padding(.leading, 14).padding(.trailing, aviso.conVer ? 4 : 14).padding(.vertical, 14)
        .background(fondo, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Self.fijo(0x0B0F17), lineWidth: 3))
        .shadow(color: .black.opacity(0.28), radius: 16, y: 6)
        .contentShape(Rectangle())
        .gesture(DragGesture(minimumDistance: 8)
            .onChanged { arrastre = min(0, $0.translation.height) }
            .onEnded {
                if $0.translation.height < -24 || $0.predictedEndTranslation.height < -80 { cerrar() }
                else { withAnimation(.easeOut(duration: 0.2)) { arrastre = 0 } }
            })
        .accessibilityAction(.escape, cerrar)
    }
}
