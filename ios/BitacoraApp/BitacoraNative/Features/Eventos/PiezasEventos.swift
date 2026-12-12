import SwiftUI

// Piezas propias de Eventos. El bloque de fecha y la cuenta atrás viven ya en DesignSystem/V2 (BloqueFecha, CuentaAtras).

enum LetraEventos {
    static var marcaAgua: Font { Tipo.poppins(64, .bold, estilo: .largeTitle) }
}

enum MedidaEventos {
    static let qrMiniatura: CGFloat = 52
}

enum TextoEventos {
    static func horario(_ e: EventoDia) -> String? {
        guard let h = e.hora else { return nil }
        return e.fin.map { "de \(h) a \($0)" } ?? h
    }
}

extension MedidaEventos {
    static let botonQR: CGFloat = 44
}

// 3.2: el tipo del evento (eventCategoria en js/nucleo.js) da un fondo palo a su tarjeta, y la cercanía, un velo rojo
// sobre el bloque de fecha (.event-sq-day-en-N del escritorio), más oscuro cuanto más cerca.
// 3.7 (Alejandro: «antes tenían categorías como en el PC y su propio símbolo»): las categorías de la web
// (EVENT_CATEGORIAS, EVENT_TYPE_LABELS y EVENT_TYPE_ICONS en js/nucleo.js). Deportes guarda la subcategoría en
// `eventType` (futbol, f1...), como la web. Los símbolos son los SVG de la web en IconosEventos.xcassets.
enum CategoriaEvento {
    static let lista = ["social", "teatro", "cine", "concierto", "deportes", "estudios", "trabajo", "salud", "hogar", "viajes", "otro"]
    static let deportes = ["futbol", "baloncesto", "f1", "motogp"]
    static let nombres = ["social": "social", "teatro": "teatro", "cine": "cine", "concierto": "concierto", "deportes": "deportes",
                          "futbol": "fútbol", "baloncesto": "baloncesto", "f1": "f1", "motogp": "moto gp", "estudios": "estudios",
                          "trabajo": "trabajo", "salud": "salud", "hogar": "hogar", "viajes": "viajes", "otro": "otro"]

    static func nombre(_ tipo: String?) -> String { nombres[tipo?.lowercased() ?? ""] ?? "otro" }
    /// El símbolo del tipo exacto (fútbol antes que deportes); lo desconocido, el de «otro».
    static func imagen(_ tipo: String?) -> String { "evento-" + (nombres[tipo?.lowercased() ?? ""] == nil ? "otro" : tipo!.lowercased()) }
    /// El que se ve en las filas: sin tipo o «otro», nil (se queda el icono de siempre).
    static func imagenFila(_ tipo: String?) -> String? {
        guard let t = tipo?.lowercased(), !t.isEmpty, t != "otro", nombres[t] != nil else { return nil }
        return "evento-" + t
    }
}

enum TonoEventos {
    static let deportes: Set<String> = ["futbol", "baloncesto", "f1", "motogp"]
    static let categorias: Set<String> = ["social", "teatro", "cine", "concierto", "deportes", "estudios", "trabajo", "salud", "hogar", "viajes", "otro"]

    static func categoria(_ tipo: String?) -> String {
        guard let t = tipo?.lowercased(), !t.isEmpty else { return "otro" }
        if deportes.contains(t) { return "deportes" }
        return categorias.contains(t) ? t : "otro"
    }

    // 3.8: los pasteles son los del calendario semanal del escritorio (`CAL_PASTEL`, js/calendario.js), con el tono hondo
    // de cada uno para la segunda línea (≥ 4,5:1 sobre su relleno) y su pareja en oscuro. «otro» se queda en blanco.
    private static func c(_ v: UInt32, _ o: UInt32) -> Color { Color(claro: v, oscuro: o, alfaClaro: 1, alfaOscuro: 1) }
    static let pasteles: [String: (relleno: UInt32, tinta: UInt32, rellenoOscuro: UInt32, tintaOscura: UInt32)] = [
        "social": (0xF6D3DE, 0x8A2E4C, 0x33212A, 0xF2B8CB),
        "teatro": (0xE9D9F6, 0x643A8C, 0x2A2233, 0xD6BFF0),
        "cine": (0xE2DAF7, 0x56408F, 0x262336, 0xC9BCF2),
        "concierto": (0xDCD5F5, 0x4B3F8A, 0x232236, 0xBFB6F0),
        "deportes": (0xD3EDDC, 0x2D6A44, 0x1C2B22, 0xA9DDBA),
        "estudios": (0xD4E3F8, 0x34558A, 0x1D2634, 0xB4CCEF),
        "trabajo": (0xF8E2C4, 0x7A4E12, 0x33291B, 0xF0C88F),
        "salud": (0xF7D7D2, 0x8A3A2E, 0x33221F, 0xF0B4A9),
        "hogar": (0xF1E8CF, 0x6B5528, 0x2E2A1E, 0xE2D3A6),
        "viajes": (0xCBEAE8, 0x1F6461, 0x1A2D2C, 0xA2DCD8),
    ]

    static func relleno(_ categoria: String) -> Color? { pasteles[categoria].map { c($0.relleno, $0.rellenoOscuro) } }
    static func tinta(_ categoria: String) -> Color { pasteles[categoria].map { c($0.tinta, $0.tintaOscura) } ?? Lienzo.tintaSecundaria }

    // Opacidad del velo rojo (en multiplicar: oscurece fondo y letra a la vez, así el contraste se conserva). Hoy ya va en
    // naranja; tope 0,15 para que el «NOV» del bloque no baje de 4,5:1.
    static func cercania(_ dias: Int) -> Double {
        switch dias {
        case 1: 0.15
        case 2: 0.12
        case 3: 0.09
        case 4: 0.07
        case 5: 0.05
        case 6: 0.035
        default: 0
        }
    }
}

struct QREventoAbierto: Identifiable {
    let id: String
    let titulo: String
    let detalle: String
    let entradas: [EntradaQR]
}
