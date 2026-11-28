import Foundation

// 3.5: fecha límite de una tarea, aparte del día en que se hace (deadlineDate frente a dueDate en Super Productivity).
// Mismo formato que plazoPoner (js/planificador.js): `fechaLimite` (AAAA-MM-DD) y `horaLimite` (HH:MM, opcional) dentro
// de la tarea, en `dayPlanner.days` o en `backlog`; sin plazo se quitan las dos claves. Va por `.extra` (no toca el enum
// común) y es idempotente: reaplicarla deja lo mismo.
enum LimiteTareaOp {
    static let tipo = "limiteTarea"
    // PLAZO_PRONTO_DIAS: «vence pronto.» enseña lo que vence en estos días o ya venció.
    static let prontoDias = 3

    /// `fecha` nil (o no válida) quita el plazo; `hora` solo cuenta con fecha.
    static func op(id: String, fecha: String?, hora: String?) -> OperacionBitacora {
        var d: [String: JSONValue] = ["id": .string(id)]
        if let fecha, LocalDay(iso: fecha) != nil {
            d["fecha"] = .string(fecha)
            if let hora, horaValida(hora) { d["hora"] = .string(hora) }
        }
        return OperacionesExtra.op(tipo, d)
    }

    static func aplicar(_ d: [String: JSONValue], _ valores: [String: JSONValue?]) -> [String: JSONValue?] {
        guard let id = d["id"]?.texto else { return valores }
        var r = valores
        r["dayPlanner"] = .some(OperacionesExtra.cambiarTarea(id, valores["dayPlanner"] ?? nil) { t in
            poner(&t, fecha: d["fecha"]?.texto, hora: d["hora"]?.texto)
        })
        return r
    }

    static func poner(_ t: inout [String: JSONValue], fecha: String?, hora: String?) {
        if let fecha, LocalDay(iso: fecha) != nil {
            t["fechaLimite"] = .string(fecha)
            if let hora, horaValida(hora) { t["horaLimite"] = .string(hora) } else { t.removeValue(forKey: "horaLimite") }
        } else {
            t.removeValue(forKey: "fechaLimite")
            t.removeValue(forKey: "horaLimite")
        }
    }

    static func horaValida(_ h: String) -> Bool {
        let p = h.split(separator: ":", omittingEmptySubsequences: false)
        guard p.count == 2, p[0].count == 2, p[1].count == 2, let a = Int(p[0]), let b = Int(p[1]) else { return false }
        return (0...23).contains(a) && (0...59).contains(b)
    }

    static func leer(_ t: [String: JSONValue]) -> (fecha: LocalDay, hora: String?)? {
        guard let f = t["fechaLimite"]?.texto.flatMap(LocalDay.init(iso:)) else { return nil }
        return (f, t["horaLimite"]?.texto.flatMap { horaValida($0) ? $0 : nil })
    }

    private static let diasSemana = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"]

    /// plazoTexto (js/planificador.js): «vence hoy 17:45», «vence mañana», «entrega vie 5», «venció ayer». `urgente` si
    /// vence hoy o ya venció (va en naranja).
    static func texto(fecha: LocalDay, hora: String?, hoy: LocalDay) -> (texto: String, urgente: Bool) {
        let n = hoy.dias(hasta: fecha)
        let h = hora.map { " " + $0 } ?? ""
        switch n {
        case ..<(-1): return ("venció hace \(-n) días", true)
        case -1: return ("venció ayer", true)
        case 0: return ("vence hoy" + h, true)
        case 1: return ("vence mañana" + h, false)
        default:
            var cal = Calendar(identifier: .gregorian)
            cal.timeZone = TimeZone(identifier: "UTC")!
            let dia = cal.date(from: DateComponents(year: fecha.year, month: fecha.month, day: fecha.day, hour: 12)).map { cal.component(.weekday, from: $0) - 1 } ?? 0
            return ("entrega \(diasSemana[dia]) \(fecha.day)" + h, false)
        }
    }
}
