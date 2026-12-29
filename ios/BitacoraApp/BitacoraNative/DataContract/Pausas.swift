import Foundation

// Semana de mínimos (js/planificador.js: enPausa y tareaApartada). Lo apartado no se enseña como pendiente esos días y
// vuelve solo: los periodos caducan por la fecha, sin que nadie los quite. Aquí solo se leen.
enum Pausas {
    static func enPausa(_ o: [String: JSONValue], _ iso: String) -> Bool {
        (o["pausas"]?.lista ?? []).contains { dentro($0, iso) }
    }

    /// Una tarea ya hecha se sigue viendo aunque estuviera apartada.
    static func apartada(_ t: [String: JSONValue], _ iso: String) -> Bool {
        t["done"]?.booleano != true && cubre(t, iso)
    }

    /// `apartada` cubre ese día, esté hecha o no: al arrastrarla no queda como atrasada.
    static func cubre(_ t: [String: JSONValue], _ iso: String) -> Bool {
        t["apartada"].map { dentro($0, iso) } ?? false
    }

    private static func dentro(_ p: JSONValue, _ iso: String) -> Bool {
        guard let desde = p["desde"]?.texto, let hasta = p["hasta"]?.texto else { return false }
        return iso >= desde && iso <= hasta
    }
}
