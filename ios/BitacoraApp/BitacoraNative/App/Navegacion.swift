import Foundation

import SwiftUI

// Tocar una pestaña de la barra. Si ya estás en ella, la pantalla sube arriba del todo.
// 3.7 (petición de Alejandro): dentro de un apartado de «menú.», el toque sube ese apartado; un segundo toque seguido
// (antes de 1,2 s) vuelve a la raíz del menú, como hacía antes el primero.
enum Navegacion {
    struct Resultado: Equatable { var pestana: Pestana; var ruta: [String]; var subir: Bool }

    static func tocar(_ p: Pestana, actual: Pestana, ruta: [String], seguido: Bool = false) -> Resultado {
        guard p == actual else { return Resultado(pestana: p, ruta: ruta, subir: false) }
        if p == .mas && !ruta.isEmpty && seguido { return Resultado(pestana: p, ruta: [], subir: false) }
        return Resultado(pestana: p, ruta: ruta, subir: true)
    }
}

/// Se pone en lo primero de la pantalla, dentro de su ScrollView: al tocar otra vez su pestaña, sube hasta aquí.
struct SubirConPestana: ViewModifier {
    // Opcional: la cabecera también se pinta fuera de la app (pruebas, vistas previas), sin coordinador.
    @Environment(AppCoordinator.self) private var c: AppCoordinator?
    @Environment(\.pestanaDeLaPila) private var pestana
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    @State private var ancla = "arriba-" + UUID().uuidString

    func body(content: Content) -> some View {
        ScrollViewReader { proxy in
            content
                .background(alignment: .top) { Color.clear.frame(height: 1).id(ancla).accessibilityHidden(true) }
                .onChange(of: pestana.flatMap { p in c?.subir[p, default: 0] } ?? 0) { antes, ahora in
                    guard pestana != nil, ahora > antes else { return }
                    withAnimation(Muelle.o(Muelle.suave, reducido: sinMovimiento)) { proxy.scrollTo(ancla, anchor: .top) }
                }
        }
    }
}

extension View {
    func subirConPestana() -> some View { modifier(SubirConPestana()) }
}

// Aperturas de cada apartado en este iPhone, por cuenta (nunca se sincronizan ni guardan textos del usuario).
// score = log2(1 + aperturas en 30 días) × 3 + aperturas en 7 días × 2 + bonus de recencia.
struct UsoApartados: Codable, Equatable, Sendable {
    var aperturas: [String: [Double]] = [:]   // vista → instantes (segundos desde 1970), los de los últimos 30 días

    mutating func anotar(_ vista: String, ahora: Date = Date()) {
        let t = ahora.timeIntervalSince1970
        var l = (aperturas[vista] ?? []).filter { t - $0 < 30 * 86400 }
        l.append(t)
        aperturas[vista] = Array(l.suffix(200))
    }

    func puntos(_ vista: String, ahora: Date = Date()) -> Double {
        let t = ahora.timeIntervalSince1970
        let l = (aperturas[vista] ?? []).filter { t - $0 < 30 * 86400 }
        guard let ultima = l.max() else { return 0 }
        let siete = l.filter { t - $0 < 7 * 86400 }.count
        let horas = (t - ultima) / 3600
        let bonus = horas < 24 ? 3.0 : horas < 72 ? 1.5 : horas < 168 ? 0.5 : 0
        return log2(1 + Double(l.count)) * 3 + Double(siete) * 2 + bonus
    }

    // Los cinco: por puntos, a igualdad por el orden del menú; si faltan, se completan con el orden del menú.
    func ranking(candidatos: [String], excluir: Set<String>, ahora: Date = Date(), cuantos: Int = 5) -> [String] {
        let lista = candidatos.filter { !excluir.contains($0) }
        let orden = Dictionary(uniqueKeysWithValues: lista.enumerated().map { ($0.element, $0.offset) })
        let usados = lista.filter { puntos($0, ahora: ahora) > 0 }
            .sorted { (puntos($0, ahora: ahora), -orden[$0]!) > (puntos($1, ahora: ahora), -orden[$1]!) }
        return Array((usados + lista.filter { !usados.contains($0) }).prefix(cuantos))
    }

    static func cargar(_ uid: String) -> UsoApartados {
        UserDefaults.standard.data(forKey: "bitacora.uso.\(uid)").flatMap { try? JSONDecoder().decode(UsoApartados.self, from: $0) } ?? UsoApartados()
    }
    func guardar(_ uid: String) {
        if let d = try? JSONEncoder().encode(self) { UserDefaults.standard.set(d, forKey: "bitacora.uso.\(uid)") }
    }
}
