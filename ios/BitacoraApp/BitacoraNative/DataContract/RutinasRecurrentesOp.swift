import Foundation

// 3.5: rutinas con contador y recurrentes «desde que la completo» / «sin amontonar» (js/planificador.js).
// - Rutina con contador: `objetivoDia` (2 o más), `unidad` opcional y `cuentas` { "AAAA-MM-DD": n }. Al llegar al objetivo
//   se pone también `completadas[dia] = true`, que es lo que leen la racha, la semana y el resto (rutinaPonerCuenta).
// - Recurrente: `desdeCompletada` (solo con intervalo) y `sinAmontonar`, booleanos que solo existen si están activos;
//   `creada` (AAAA-MM-DD) al crearla, para no traer como atrasado un día de antes de que existiera.
// Las tres operaciones escriben valores absolutos (idempotentes) y conservan las claves que no conocen.
enum RutinasRecurrentesOp {
    static let contar = "rutinaContar"
    static let guardarRutina = "rutinaGuardar"
    static let guardarRecurrente = "recurrenteGuardar"
    static let maxObjetivo = 9999
    static let maxUnidad = 30

    static func claves(_ tipo: String) -> [String] { tipo == guardarRecurrente ? ["recurringTasks"] : ["habits"] }

    static func opContar(id: String, dia: String, valor: Int) -> OperacionBitacora {
        OperacionesExtra.op(contar, ["id": .string(id), "dia": .string(dia), "valor": .number(String(max(0, valor)))])
    }

    // objetivo 0 = sin contador (hecha o no).
    static func opGuardarRutina(id: String, texto: String, momento: String, objetivo: Int, unidad: String) -> OperacionBitacora {
        var d: [String: JSONValue] = ["id": .string(id), "texto": .string(texto), "momento": .string(momento)]
        if objetivo >= 2 {
            d["objetivoDia"] = .number(String(min(maxObjetivo, objetivo)))
            let u = unidad.trimmingCharacters(in: .whitespacesAndNewlines)
            if !u.isEmpty { d["unidad"] = .string(String(u.prefix(maxUnidad))) }
        }
        return OperacionesExtra.op(guardarRutina, d)
    }

    static func opGuardarRecurrente(id: String, texto: String, ajustes a: AjustesRecurrente, hoy: String) -> OperacionBitacora {
        var d: [String: JSONValue] = ["id": .string(id), "texto": .string(texto), "frecuencia": .string(a.frecuencia), "hoy": .string(hoy),
                                      "desdeCompletada": .bool(a.frecuencia == "intervalo" && a.desdeCompletada), "sinAmontonar": .bool(a.sinAmontonar)]
        switch a.frecuencia {
        case "semanal": d["diasSemana"] = .array((a.diasSemana.isEmpty ? [1] : a.diasSemana.sorted()).map { .number(String($0)) })
        case "mensual": d["diaMes"] = .number(String(min(31, max(1, a.diaMes))))
        case "intervalo":
            d["intervaloDias"] = .number(String(min(365, max(2, a.intervaloDias))))
            d["intervaloInicio"] = .string(a.intervaloInicio ?? hoy)
        default: break
        }
        return OperacionesExtra.op(guardarRecurrente, d)
    }

    static func entero(_ v: JSONValue?) -> Int? { v.flatMap { Dinero.decimal($0) }.map { NSDecimalNumber(decimal: $0).intValue } }

    static func objetivo(_ h: [String: JSONValue]) -> Int { let n = entero(h["objetivoDia"]) ?? 0; return n >= 2 ? n : 0 }

    // rutinaCuenta: un día marcado sin cuenta (registrar_dia, un día pasado) vale como objetivo cumplido.
    static func cuenta(_ h: [String: JSONValue], _ dia: String) -> Int {
        let n = entero(h["cuentas"]?[dia]) ?? 0
        return n > 0 ? n : (h["completadas"]?[dia]?.booleano == true ? objetivo(h) : 0)
    }

    static func aplicar(_ tipo: String, _ d: [String: JSONValue], _ valores: [String: JSONValue?]) -> [String: JSONValue?] {
        var r = valores
        guard let id = d["id"]?.texto, !id.isEmpty else { return r }
        switch tipo {
        case contar:
            guard let dia = d["dia"]?.texto, LocalDay(iso: dia) != nil, var lista = (valores["habits"] ?? nil)?.lista,
                  let n = lista.firstIndex(where: { $0["id"]?.comoId == id }), var h = lista[n].objeto else { break }
            let obj = objetivo(h)
            guard obj > 0 else { break }
            let valor = max(0, entero(d["valor"]) ?? 0)
            var cuentas = h["cuentas"]?.objeto ?? [:]
            var hechas = h["completadas"]?.objeto ?? [:]
            if valor > 0 { cuentas[dia] = .number(String(valor)) } else { cuentas.removeValue(forKey: dia) }
            if valor >= obj { hechas[dia] = .bool(true) } else { hechas.removeValue(forKey: dia) }
            h["cuentas"] = .object(cuentas)
            h["completadas"] = .object(hechas)
            lista[n] = .object(h)
            r["habits"] = .some(.array(lista))
        case guardarRutina:
            // guardarRutina (js/planificador.js): Object.assign de los campos del formulario; lo demás se queda.
            var lista = (valores["habits"] ?? nil)?.lista ?? []
            let texto = (d["texto"]?.texto ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !texto.isEmpty else { break }
            let n = lista.firstIndex(where: { $0["id"]?.comoId == id })
            var h = n.flatMap { lista[$0].objeto } ?? ["id": .string(id), "activo": .bool(true), "completadas": .object([:]), "frecuencia": .object(["tipo": .string("diaria")])]
            h["texto"] = .string(texto)
            h["momento"] = .string(d["momento"]?.texto ?? "")
            for k in ["objetivoDia", "unidad"] { if let v = d[k] { h[k] = v } else { h.removeValue(forKey: k) } }
            if let n { lista[n] = .object(h) } else { lista.append(.object(h)) }
            r["habits"] = .some(.array(lista))
        case guardarRecurrente:
            // saveRecurringTask (js/planificador.js): crea o cambia; los campos de otra frecuencia se quedan como estén.
            var lista = (valores["recurringTasks"] ?? nil)?.lista ?? []
            let texto = (d["texto"]?.texto ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !texto.isEmpty, let frecuencia = d["frecuencia"]?.texto, ["diaria", "semanal", "mensual", "intervalo"].contains(frecuencia) else { break }
            let n = lista.firstIndex(where: { $0["id"]?.comoId == id })
            var t = n.flatMap { lista[$0].objeto } ?? ["id": .string(id), "activo": .bool(true), "completadas": .object([:]), "creada": .string(d["hoy"]?.texto ?? "")]
            t["texto"] = .string(texto)
            t["frecuencia"] = .string(frecuencia)
            for k in ["diasSemana", "diaMes", "intervaloDias", "intervaloInicio"] { if let v = d[k] { t[k] = v } }
            for k in ["desdeCompletada", "sinAmontonar"] { if d[k]?.booleano == true { t[k] = .bool(true) } else { t.removeValue(forKey: k) } }
            if let n { lista[n] = .object(t) } else { lista.append(.object(t)) }
            r["recurringTasks"] = .some(.array(lista))
        default:
            break
        }
        return r
    }
}

// Lo que el editor de recurrentes necesita de cada una (la lectura del plan lo trae ya hecho).
struct AjustesRecurrente: Sendable, Equatable {
    var frecuencia = "diaria"
    var diasSemana: [Int] = [1]
    var diaMes = 1
    var intervaloDias = 2
    var intervaloInicio: String?
    var desdeCompletada = false
    var sinAmontonar = false

    static func de(_ t: [String: JSONValue]) -> AjustesRecurrente {
        var a = AjustesRecurrente()
        let f = t["frecuencia"]?.texto ?? "diaria"
        a.frecuencia = ["diaria", "semanal", "mensual", "intervalo"].contains(f) ? f : "diaria"
        let dias = (t["diasSemana"]?.lista ?? []).compactMap { RutinasRecurrentesOp.entero($0) }
        a.diasSemana = dias.isEmpty ? [RutinasRecurrentesOp.entero(t["diaSemana"]) ?? 1] : dias
        a.diaMes = RutinasRecurrentesOp.entero(t["diaMes"]) ?? 1
        a.intervaloDias = RutinasRecurrentesOp.entero(t["intervaloDias"]) ?? 2
        a.intervaloInicio = t["intervaloInicio"]?.texto
        a.desdeCompletada = t["desdeCompletada"]?.booleano == true
        a.sinAmontonar = t["sinAmontonar"]?.booleano == true
        return a
    }
}

// isRecurringTaskDueToday con las dos opciones de la 3.5 (js/planificador.js). `tocaFecha` es el calendario fijo de siempre.
extension LecturaPlanificador {
    static func tocaHoy(_ t: [String: JSONValue], _ dia: LocalDay) -> Bool {
        guard t["activo"]?.booleano == true else { return false }
        if Pausas.enPausa(t, dia.iso) { return t["completadas"]?[dia.iso]?.booleano == true }
        let desdeHecha = desdeCompletada(t)
        let sinAmontonar = t["sinAmontonar"]?.booleano == true
        if t["completadas"]?[dia.iso]?.booleano == true && (desdeHecha || sinAmontonar) { return true }
        if desdeHecha { return dia.iso >= siguiente(t, dia) }
        if tocaFecha(t, dia) { return true }
        return sinAmontonar && atrasadaDesde(t, dia) != nil
    }

    // El último día que tocaba antes de `dia` si se quedó sin hacer (recurrenteAtrasadaDesde), o nil.
    static func atrasadaDesde(_ t: [String: JSONValue], _ dia: LocalDay) -> String? {
        if desdeCompletada(t) {
            let s = siguiente(t, dia)
            return s < dia.iso && t["completadas"]?[dia.iso]?.booleano != true ? s : nil
        }
        guard t["sinAmontonar"]?.booleano == true, !tocaFecha(t, dia) else { return nil }
        let ultima = ultimaHecha(t, antesDe: dia) ?? ""
        let creada = t["creada"]?.texto ?? ""
        var d = dia
        for _ in 0..<366 {
            d = d.sumando(dias: -1)
            if d.iso <= ultima || (!creada.isEmpty && d.iso < creada) { return nil }
            if tocaFecha(t, d) { return d.iso }
        }
        return nil
    }

    private static func desdeCompletada(_ t: [String: JSONValue]) -> Bool {
        t["desdeCompletada"]?.booleano == true && t["frecuencia"]?.texto == "intervalo" && (RutinasRecurrentesOp.entero(t["intervaloDias"]) ?? 0) > 0
    }

    private static func ultimaHecha(_ t: [String: JSONValue], antesDe dia: LocalDay) -> String? {
        (t["completadas"]?.objeto ?? [:]).filter { $0.key < dia.iso && $0.value.booleano == true }.keys.max()
    }

    private static func siguiente(_ t: [String: JSONValue], _ dia: LocalDay) -> String {
        guard let u = ultimaHecha(t, antesDe: dia), let d = LocalDay(iso: u) else {
            return [t["intervaloInicio"]?.texto, t["creada"]?.texto].compactMap { $0 }.first { !$0.isEmpty } ?? dia.iso
        }
        return d.sumando(dias: RutinasRecurrentesOp.entero(t["intervaloDias"]) ?? 1).iso
    }
}
