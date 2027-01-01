import SwiftUI

// 3.17: el color dice de qué parte de tu vida es cada cosa, como en la web (AMBITOS en js/mar.js): tu día, azul; tu casa,
// verde; lo que construyes, ámbar; tu gente y tu tiempo, coral. `punto` para marcas y `tinta` para iconos y letras.
enum Ambito: Int, CaseIterable, Hashable, Sendable {
    case dia, casa, obra, gente, app

    var nombre: String {
        switch self {
        case .dia: "cada día."
        case .casa: "tu casa."
        case .obra: "lo que construyes."
        case .gente: "tu gente y tu tiempo."
        case .app: "la app."
        }
    }

    // Las vistas de cada uno, en el orden del menú. Las que no están son de la app.
    private static let vistas: [Ambito: [String]] = [
        .dia: ["planner", "habits", "notes", "finances", "listas"],
        .casa: ["compra", "documents", "actualizaciones", "links", "transporte", "vault"],
        .obra: ["studies", "estudiar", "universidad", "work", "projects", "goals", "profesorado"],
        .gente: ["events", "friends", "culture", "travels", "collectibles"],
    ]

    static func de(vista: String) -> Ambito { vistas.first { $0.value.contains(vista) }?.key ?? .app }

    /// Los apartados repartidos por ámbito, sin el calendario (está en la barra).
    static func repartir(_ todos: [Apartado]) -> [(ambito: Ambito, apartados: [Apartado])] {
        let lista = todos.filter { $0.vista != "calendar" }
        return allCases.compactMap { a in
            let suyos = lista.filter { de(vista: $0.vista) == a }
            guard !suyos.isEmpty else { return nil }
            let orden = vistas[a] ?? []
            return (a, orden.isEmpty ? suyos : suyos.sorted { (orden.firstIndex(of: $0.vista) ?? 99) < (orden.firstIndex(of: $1.vista) ?? 99) })
        }
    }

    // ambitoDe(x) de la web.
    static func de(_ e: EventoDia) -> Ambito {
        switch e.tipo {
        case "birthday", "travel": return .gente
        case "work", "laboral", "estudio", "exam", "assignment": return .obra
        case "pago": return .dia
        default:
            switch e.tipoEvento {
            case "estudios", "trabajo": return .obra
            case "hogar": return .casa
            case "salud", "otro", "": return .dia
            default: return .gente
            }
        }
    }
    static func de(_ t: TareaPlan) -> Ambito { t.deTrabajo ? .obra : t.id.hasPrefix("desc_") ? .casa : .dia }

    var punto: Color {
        switch self {
        case .dia: Color(claro: 0x658DC9, oscuro: 0x5F86CC)
        case .casa: Color(claro: 0x1B683E, oscuro: 0x3FAF78)
        case .obra: Color(claro: 0xD8A942, oscuro: 0xC4932B)
        case .gente: Color(claro: 0xD67064, oscuro: 0xC9584B)
        case .app: Color(claro: 0x3A3D42, oscuro: 0xD5D0C5)
        }
    }
    var tinta: Color {
        switch self {
        case .dia: Color(claro: 0x3F5F9E, oscuro: 0x8FB0E8)
        case .casa: Color(claro: 0x1B683E, oscuro: 0x6FCB9C)
        case .obra: Color(claro: 0x7D5A10, oscuro: 0xE0B45E)
        case .gente: Color(claro: 0xA3402F, oscuro: 0xE88B7E)
        case .app: Color(claro: 0x3A3D42, oscuro: 0xD5D0C5)
        }
    }
}
