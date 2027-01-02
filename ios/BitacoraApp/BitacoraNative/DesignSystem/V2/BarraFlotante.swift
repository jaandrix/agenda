import SwiftUI

// La barra de abajo (3.17, como la web): de lado a lado, con cada icono y su nombre y el botón de apuntar en medio. No lleva
// fondo: lo pone el armazón (el mar en Inicio, blanco en lo demás). Nunca sube con el teclado: el armazón la esconde.
struct BarraFlotante: View {
    struct Pestana: Identifiable, Equatable {
        let id: String
        let titulo: String
        let icono: String
    }

    let pestanas: [Pestana]
    let activa: String
    let elegir: (String) -> Void
    let apuntar: () -> Void
    /// Pulsación larga en una pestaña (en «menú.», los apartados más usados).
    var mantener: ((String) -> Void)?
    /// La pestaña cuyo marco se publica en AnclaMenuKey (para anclar el bocadillo de «más usados»).
    var anclada: String? = "mas"

    @State private var largo: String?
    // 3.8.2 (rendimiento): la pestaña cambia al apoyar el dedo, no al soltarlo; el toque que llega al soltar se ignora.
    @GestureState private var dedo: String?
    @State private var apoyo: (id: String, en: Date)?

    var body: some View {
        HStack(spacing: 0) {
            ForEach(Array(pestanas.enumerated()), id: \.element.id) { i, p in
                if i == pestanas.count / 2 { BotonApuntar(accion: apuntar).frame(maxWidth: .infinity) }
                boton(p)
            }
        }
        .padding(.horizontal, Medida.xxs)
        .frame(height: Medida.alturaBarra)
        .sensoryFeedback(.selection, trigger: activa)
    }

    @ViewBuilder private func boton(_ p: Pestana) -> some View {
        let on = p.id == activa
        let base = Button {
            if largo == p.id { largo = nil; return }
            if let a = apoyo, a.id == p.id, Date().timeIntervalSince(a.en) < 5 { apoyo = nil; return }
            elegir(p.id)
        } label: {
            VStack(spacing: 5) {
                Icono(id: p.icono, activo: on)
                Text(p.titulo + ".").font(on ? Letra.etiqueta : Letra.mini).lineLimit(1).minimumScaleFactor(0.78)
            }
            .foregroundStyle(on ? Lienzo.tinta : Lienzo.tintaBarra)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .contentShape(Rectangle())
        }
        .buttonStyle(Pulsable(escala: 0.9, haptica: false))
        .accessibilityLabel(p.titulo)
        .accessibilityAddTraits(on ? .isSelected : [])
        .simultaneousGesture(DragGesture(minimumDistance: 0).updating($dedo) { _, estado, _ in
            // 3.14: «menú.» también cambia al apoyar; si se mantiene pulsado, «más usados.» sale encima.
            guard estado == nil else { return }
            estado = p.id
            DispatchQueue.main.async { apoyo = (p.id, Date()); elegir(p.id) }
        })
        .simultaneousGesture(LongPressGesture(minimumDuration: 0.36).onEnded { _ in
            guard let mantener else { return }
            largo = p.id
            Haptica.media(0.6)
            mantener(p.id)
            // Si el sistema no llega a mandar el toque al soltar, el siguiente no debe tragarse.
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.9) { if largo == p.id { largo = nil } }
        }, including: p.id == anclada ? .all : .subviews)

        if p.id == anclada, let mantener {
            // 3.2: la pulsación larga no existe para VoiceOver; se ofrece como acción.
            base.anchorPreference(key: AnclaMenuKey.self, value: .bounds) { $0 }
                .accessibilityAction(named: "más usados") { mantener(p.id) }
        } else if p.id == anclada {
            base.anchorPreference(key: AnclaMenuKey.self, value: .bounds) { $0 }
        } else {
            base
        }
    }
}
