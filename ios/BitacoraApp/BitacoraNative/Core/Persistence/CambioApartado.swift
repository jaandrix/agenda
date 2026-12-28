import Foundation

// Un cambio que salió de la cola sin subirse: esta versión no lo entiende o el servidor rechazó sus datos. Se guarda
// entero (`crudo`) en `apartadas.json`, y solo el usuario decide si se vuelve a intentar o se descarta (en «estado.»).
struct CambioApartado: Codable, Sendable, Equatable, Identifiable {
    enum Motivo: String, Codable, Sendable {
        case ilegible, rechazado
        // Iba detrás de uno rechazado y sin él no hace nada (marcar una tarea que no llegó a crearse).
        case dependiente
        // El archivo entero de la cola no se entendía: `crudo` es el nombre con el que se conserva.
        case archivo
    }

    let id: String
    let motivo: Motivo
    let crudo: String
    let cuando: Date

    var refBandeja: String? { valor?["operacion"].flatMap(Self.ref) }

    private var valor: JSONValue? {
        guard motivo != .archivo else { return nil }
        return try? LectorJSON.valor(Data(crudo.utf8))
    }

    // El JSON de una operación es {"crearTarea": {"titulo": ...}}; las `extra` llevan dentro su tipo y su propio JSON.
    private static func partes(_ op: JSONValue) -> (caso: String, datos: JSONValue)? {
        guard let (caso, datos) = op.objeto?.first else { return nil }
        guard caso == "extra", let tipo = datos["tipo"]?.texto else { return (caso, datos) }
        let dentro = datos["json"]?.texto.flatMap { try? LectorJSON.valor(Data($0.utf8)) }
        return (tipo, dentro ?? .null)
    }

    private static func ref(_ op: JSONValue) -> String? {
        guard let p = partes(op), p.caso == OperacionesExtra.conector || p.caso == OperacionesExtra.descartarConector else { return nil }
        return p.datos["ref"]?.texto
    }

    /// «crear tarea, llamar al dentista»: lo justo para decidir qué hacer con él.
    var descripcion: String {
        if motivo == .archivo { return "la cola de cambios de este iphone, que no se entiende" }
        guard let op = valor?["operacion"], let p = Self.partes(op) else { return "un cambio que no se entiende" }
        let nombre = p.caso.reduce(into: "") { s, c in s += c.isUppercase ? " " + c.lowercased() : String(c) }
        let datos = p.datos["op"] ?? p.datos
        let titulo = ["titulo", "title", "concepto", "texto", "nombre", "resumen"].lazy.compactMap { datos[$0]?.texto }.first { !$0.isEmpty }
        return titulo.map { "\(nombre), \($0.prefix(80))" } ?? nombre
    }

    var explicacion: String {
        switch motivo {
        case .ilegible: return "esta versión de la app no lo entiende."
        case .rechazado: return "la nube no admitió sus datos."
        case .dependiente: return "dependía de otro cambio apartado."
        case .archivo: return "se conserva tal cual por si se puede recuperar."
        }
    }
}

extension OperacionBitacora {
    // La fila de la bandeja del conector que aplica o descarta esta operación («ia_<id>»).
    var refBandeja: String? {
        guard case let .extra(tipo, json) = self, tipo == OperacionesExtra.conector || tipo == OperacionesExtra.descartarConector else { return nil }
        return (try? LectorJSON.valor(Data(json.utf8)))?["ref"]?.texto
    }
}
