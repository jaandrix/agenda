import Foundation

// 3.14: los formateadores se hacen una vez y se comparten. Crear uno cuesta más que pintar la fila que lo pide, y varias
// listas (envíos, viajes, empleo, conexiones, notas) creaban dos o tres por fila. Usarlos desde varios hilos es seguro;
// lo que no se puede es cambiarlos, así que cada patrón tiene el suyo.
enum Formatos {
    private static let cerrojo = NSLock()
    private static var fechas: [String: DateFormatter] = [:]

    static func fecha(_ patron: String, locale: String = "es_ES", zona: TimeZone = CalendarioBitacora.madrid.zona) -> DateFormatter {
        let clave = patron + "|" + locale + "|" + zona.identifier
        cerrojo.lock(); defer { cerrojo.unlock() }
        if let f = fechas[clave] { return f }
        let f = DateFormatter()
        f.locale = Locale(identifier: locale); f.timeZone = zona; f.dateFormat = patron
        fechas[clave] = f
        return f
    }

    private static let isoConFraccion: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; return f
    }()
    private static let isoSinFraccion = ISO8601DateFormatter()

    /// «2026-12-30T09:15:00.000Z», con o sin fracción de segundo.
    static func instante(_ iso: String) -> Date? { isoConFraccion.date(from: iso) ?? isoSinFraccion.date(from: iso) }

    static let cantidad: NumberFormatter = {
        let f = NumberFormatter()
        f.locale = Locale(identifier: "es_ES"); f.numberStyle = .decimal; f.maximumFractionDigits = 8
        return f
    }()
}
